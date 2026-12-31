import crypto from 'node:crypto';

import Elysia, { status, type Cookie } from 'elysia';

import dbscDB from '../db/impl/DBSCDB';
import userDB, { BOUND_TTL, SESSION_TTL, sessionIssuedAt } from '../db/impl/UserDB';

import { createChallengeStore, DBSC_REFRESH_PATH, DBSC_REGISTER_PATH, readProof, registrationChallenges, unquote, verifyProof } from '../util/dbsc';
import { origin } from '../util/llms';
import { clientIP, createLimiter } from '../util/ratelimit';

import type { DBBinding, DBUser } from '../../../types';

const refreshChallenges = createChallengeStore<string>();
const limiter = createLimiter(120, 60 * 1000);

const tooMany = () => status(429, { error: 'too many requests, please try again later' });

const issueSession = (user: DBUser, binding: DBBinding, session: Cookie<unknown>) => {
    session.value = userDB.createSession(user, binding.id);
    session.httpOnly = true;
    session.path = '/';
    session.sameSite = 'lax';
    session.secure = true;
    session.maxAge = BOUND_TTL / 1000;

    return {
        session_identifier: binding.id,
        refresh_url: DBSC_REFRESH_PATH,
        scope: { origin, include_site: false, scope_specification: [] },
        credentials: [{ type: 'cookie', name: 'session', attributes: 'Path=/; Secure; HttpOnly; SameSite=Lax' }],
        allowed_refresh_initiators: ['*']
    };
}

const dbsc = new Elysia({ name: 'dbsc' })
    .guard({ detail: { hide: true } })

    .post(DBSC_REGISTER_PATH, ({ request, server, cookie: { session } }) => {
        if (limiter.hit(clientIP(request, server))) return tooMany();

        const proof = readProof(unquote(request.headers.get('secure-session-response')));
        const pending = proof && registrationChallenges.consume(proof.challenge);
        if (!proof || !pending) return status(400, { error: 'invalid registration' });

        const alg = proof.alg === 'ES256' || proof.alg === 'RS256' ? proof.alg : undefined;
        if (!alg || !proof.jwk || !verifyProof(proof, alg, proof.jwk)) return status(400, { error: 'invalid proof' });

        const user = userDB.getSession(pending.token);
        if (!user || user.id !== pending.userId) return status(400, { error: 'session is no longer valid' });

        const now = Date.now();
        for (const old of dbscDB.getLinks('userId', user.id)) if (old.expiresAt < now) dbscDB.remove(old.id);

        const binding = dbscDB.add({
            id: crypto.randomBytes(16).toString('hex'),
            userId: user.id,
            loginToken: pending.token,
            alg,
            jwk: crypto.createPublicKey({ key: proof.jwk, format: 'jwk' }).export({ format: 'jwk' }),
            createdAt: now,
            expiresAt: sessionIssuedAt(pending.token) + SESSION_TTL
        });

        return issueSession(user, binding, session!);
    })

    .post(DBSC_REFRESH_PATH, ({ request, server, set, cookie: { session } }) => {
        if (limiter.hit(clientIP(request, server))) return tooMany();

        const binding = dbscDB.get(unquote(request.headers.get('sec-secure-session-id')));
        const user = binding && userDB.get(binding.userId);
        if (!binding || !user || binding.expiresAt < Date.now()) return status(401, { error: 'session ended' });

        const proof = readProof(unquote(request.headers.get('secure-session-response')));

        if (!proof || refreshChallenges.consume(proof.challenge) !== binding.id) {
            set.headers['secure-session-challenge'] = `"${refreshChallenges.create(binding.id)}";id="${binding.id}"`;
            return status(403, { error: 'proof required' });
        }

        if (!verifyProof(proof, binding.alg, binding.jwk)) return status(401, { error: 'invalid proof' });

        return issueSession(user, binding, session!);
    })

export default dbsc;
