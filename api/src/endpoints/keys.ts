import crypto from 'node:crypto';

import Elysia, { status, t } from 'elysia';

import apiKeyDB from '../db/impl/APIKeyDB.js';
import appDB from '../db/impl/AppDB.js';
import userDB from '../db/impl/UserDB.js';

import { canSignIn } from './oauth.js';

import { keyVersionOf, mintKey } from '../util/apiKey.js';
import { clientIP, createLimiter } from '../util/ratelimit.js';

import type { DBApp } from '../../../types';

const createKeyLimiter = createLimiter(10, 60 * 1000);
const revokedLimiter = createLimiter(60, 60 * 1000);

const EXPIRY_DAYS = [7, 30, 90, 365];
const MAX_KEYS = 100;

export const revokeLockedOutKeys = (appId: string): void => {
    const app = appDB.get(appId);

    for (const key of apiKeyDB.getAll()) {
        if (key.appId !== appId || key.revokedAt !== undefined || (app && canSignIn(app, key.userId))) continue;
        apiKeyDB.update(key.id, { revokedAt: Date.now() });
    }
}

const keys = new Elysia()
    .guard({ detail: { hide: true } })

    .post('/api/keys/revoked', ({ body, request, server }) => {
        if (revokedLimiter.hit(clientIP(request, server))) return status(429, { error: 'too many requests, please try again later' });

        const app = appDB.get(body.id);
        const given = Buffer.from(body.secret);
        const real = Buffer.from(app?.secret ?? '');
        if (!app || given.length !== real.length || !crypto.timingSafeEqual(given, real)) return status(401, { error: 'invalid app id or secret' });

        const now = Date.now();
        const revoked = apiKeyDB.getAll()
            .filter((k) => k.appId === app.id && k.revokedAt !== undefined && k.expiresAt > now)
            .map((k) => `${k.userId}.${k.serial}`);

        return { revoked };
    }, { body: t.Object({
        id: t.String({ description: 'your client ID' }),
        secret: t.String({ description: 'your client secret' })
    }), detail: {
        hide: false,
        summary: 'list deleted API keys',
        description: 'returns a list of all the deleted API keys for your app',
        responses: {
            200: { description: 'the full list', content: { 'application/json': { example: { revoked: ['1.3', '7.1'] } } } },
            401: { description: 'invalid app id or secret' },
            429: { description: 'more than 60 requests a minute from one IP' }
        }
    } })

    .resolve(({ cookie }) => {
        if (cookie.session && typeof cookie.session.value === 'string') {
            const user = userDB.getSession(cookie.session.value);
            if (user) return { user };
        }

        return status(401, { error: 'not logged in' });
    })

    .post('/api/v1/keys/list', ({ user }) => {
        const owned = appDB.getLinks('ownerId', user.id).map((a) => a.id);
        const mintable = [...new Set([...user.connectedIds, ...owned])]
            .map((id) => appDB.get(id))
            .filter((a): a is DBApp => a !== undefined && canSignIn(a, user.id))
            .map((a) => ({ id: a.id, name: a.name, url: a.url, icon: a.icon }));

        const list = apiKeyDB.getLinks('userId', user.id)
            .map((k) => ({ id: k.id, name: k.name, appId: k.appId, appName: appDB.get(k.appId)?.name ?? 'deleted app', last4: k.last4, createdAt: k.createdAt, expiresAt: k.expiresAt, revokedAt: k.revokedAt }))
            .sort((a, b) => b.createdAt - a.createdAt);

        return { keys: list, apps: mintable };
    })

    .post('/api/v1/keys/create', ({ body, user }) => {
        const name = body.name.trim();
        if (name.length < 1) return status(400, { error: 'key name too short' });
        if (name.length > 32) return status(413, { error: 'key name too long' });
        if (!EXPIRY_DAYS.includes(body.days)) return status(400, { error: 'invalid expiry' });

        const app = appDB.get(body.appId);
        if (!app || !canSignIn(app, user.id)) return status(404, { error: 'app not found' });

        if (createKeyLimiter.hit(String(user.id))) return status(429, { error: 'too many attempts, please try again later' });

        const existing = apiKeyDB.getLinks('userId', user.id);
        if (existing.length >= MAX_KEYS) return status(413, { error: 'too many keys' });

        const serial = Math.max(0, ...existing.map((k) => k.serial)) + 1;

        const createdAt = Date.now();
        const expiresAt = createdAt + body.days * 24 * 60 * 60 * 1000;

        const key = mintKey(app.id, keyVersionOf(app), user.id, serial, 0, expiresAt);
        if (!key) return status(500, { error: 'failed to create key' });

        apiKeyDB.add({ id: crypto.randomBytes(8).toString('hex'), userId: user.id, appId: app.id, serial, last4: key.slice(-4), name, createdAt, expiresAt });

        return { key };
    }, { body: t.Object({ appId: t.String(), name: t.String(), days: t.Number() }) })

    .post('/api/v1/keys/revoke', ({ body, user }) => {
        const key = apiKeyDB.get(body.id);
        if (!key || key.userId !== user.id) return status(404, { error: 'key not found' });
        if (key.revokedAt !== undefined) return status(400, { error: 'that key is already deleted' });

        apiKeyDB.update(key.id, { revokedAt: Date.now() });

        return {};
    }, { body: t.Object({ id: t.String() }) })

export default keys;
