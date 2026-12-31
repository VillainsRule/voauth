import { Elysia, status, t } from 'elysia';

import appDB from '../db/impl/AppDB';
import passkeyDB from '../db/impl/PasskeyDB';
import userDB, { SESSION_TTL } from '../db/impl/UserDB';

import Hasher, { passwordError } from '../util/hasher';
import { registrationHeader } from '../util/dbsc';
import { clearLoginCode, consumeLoginCode, createApproval, createLoginCode, getApproval, LOGIN_CODE_TTL, pendingApprovals, removeApproval } from '../util/loginCode';
import { clientIP, createLimiter } from '../util/ratelimit';
import { signUID } from '../util/uid';

import { findTargetApp, requestConsent } from './oauth';

const passkeysConfigured = typeof process.env.RP_ID === 'string';

const lookupLimiter = createLimiter(30, 60 * 1000);
const accountLimiter = createLimiter(20, 60 * 1000);
const joinLimiter = createLimiter(5, 60 * 60 * 1000);
const loginFailures = createLimiter(10, 15 * 60 * 1000);

const tooMany = () => status(429, { error: 'too many attempts, please try again later' });

const publicKey = 'public-key' as const;

const isValidUsername = (username: string): boolean => /^[a-z0-9_]+$/.test(username) && username !== '__proto__';

const auth = new Elysia({ name: 'auth' })
    .guard({ detail: { hide: true } })

    .post('/api/auth/flow/username', async ({ body, request, server }) => {
        if (lookupLimiter.hit(clientIP(request, server))) return tooMany();

        if (body.username.length < 2) return status(400, { error: 'username too short' });
        if (body.username.length > 16) return status(413, { error: 'username too long' });

        const user = userDB.getLink('username', body.username);
        const allowCredentials = user ? user.passkeyIds.map(e => passkeyDB.get(e)).filter(e => !!e).map(e => e && ({ type: publicKey, id: e.id, transports: e.transports })) : [];

        if (user) return { allowCredentials };
        if (!isValidUsername(body.username)) return status(400, { error: 'usernames can only use lowercase letters, numbers, and underscores' });
        return status(404, { error: 'user not found' });
    }, { body: t.Object({ username: t.String() }) })

    .post('/api/auth/flow/create', async ({ body, request, server, set, cookie: { session } }) => {
        const ip = clientIP(request, server);
        if (accountLimiter.hit(ip)) return tooMany();

        const pwError = passwordError(body.password);
        if (pwError) return status(400, { error: pwError });

        const user = userDB.getLink('username', body.username);
        if (user) return status(403, { error: 'username already taken' });

        if (body.username.length < 2) return status(400, { error: 'username too short' });
        if (body.username.length > 16) return status(413, { error: 'username too long' });
        if (!isValidUsername(body.username)) return status(400, { error: 'usernames can only use lowercase letters, numbers, and underscores' });

        if (joinLimiter.hit(ip)) return tooMany();

        const newUser = userDB.add({
            id: userDB.keys.length,
            username: body.username,
            password: Hasher.encode(body.password),
            sessions: [],
            passkeyIds: [],
            connectedIds: []
        });

        const token = userDB.createSession(newUser);
        session.value = token;
        session.httpOnly = true;
        session.path = '/';
        session.sameSite = 'lax';
        session.secure = true;
        session.expires = new Date(Date.now() + SESSION_TTL);
        set.headers['secure-session-registration'] = registrationHeader(newUser.id, token);

        return { user: { id: newUser.id, username: newUser.username }, instance: { passkeysConfigured } };
    }, { body: t.Object({ username: t.String(), password: t.String() }), cookie: t.Object({ session: t.Optional(t.String()) }) })

    .post('/api/auth/flow/password', async ({ body, request, server, set, cookie: { session, uid } }) => {
        try {
            const ip = clientIP(request, server);
            if (accountLimiter.hit(ip)) return tooMany();

            if (body.password.length > 100) return status(413, { error: 'password too long' });

            const user = userDB.getLink('username', body.username);
            if (!user) return status(404, { error: 'user not found' });

            if (loginFailures.blocked(ip)) return tooMany();

            if (body.oauth && consumeLoginCode(user.id, body.password)) {
                const app = findTargetApp(user.id, body.oauth);
                return 'error' in app ? status(400, app) : { approval: createApproval(user.id, body.oauth, ip) };
            }

            if (!Hasher.matches(body.password, user.password)) {
                loginFailures.hit(ip);
                return status(401, { error: 'incorrect password' });
            }

            const token = userDB.createSession(user);
            session.value = token;
            session.httpOnly = true;
            session.path = '/';
            session.sameSite = 'lax';
            session.secure = true;
            session.expires = new Date(Date.now() + SESSION_TTL);
            set.headers['secure-session-registration'] = registrationHeader(user.id, token);

            const expireDate = new Date()
            expireDate.setDate(expireDate.getDate() + 400)

            uid.value = signUID(user.id);
            uid.httpOnly = true;
            uid.path = '/';
            uid.sameSite = 'lax';
            uid.secure = true;
            uid.expires = expireDate;

            return { user: { id: user.id, username: user.username }, instance: { passkeysConfigured } };
        } catch (error) {
            console.error(error);
            return status(500, {});
        }
    }, { body: t.Object({ username: t.String(), password: t.String(), oauth: t.Optional(t.Object({ clientId: t.String(), redirectURI: t.String(), state: t.Optional(t.String()) })) }) })

    .post('/api/auth/password', async ({ body, cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        const pwError = passwordError(body.password);
        if (pwError) return status(400, { error: pwError });

        userDB.update(user.id, { password: Hasher.encode(body.password) });
        userDB.endOtherSessions(user, session.value);
        clearLoginCode(user.id);

        return {};
    }, { body: t.Object({ password: t.String() }), cookie: t.Cookie({ session: t.String() }) })

    .post('/api/auth/code', async ({ cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        return { code: createLoginCode(user.id), expiresIn: LOGIN_CODE_TTL };
    }, { cookie: t.Cookie({ session: t.String() }) })

    .post('/api/auth/approvals/status', async ({ body }) => {
        const approval = getApproval(body.id);
        if (!approval) return status(400, { error: 'login expired; please start again with a new code' });
        if (approval.approved === undefined) return { pending: true };

        removeApproval(body.id);
        if (!approval.approved) return status(403, { error: 'your login was denied' });

        const result = requestConsent(approval.userId, approval.target);
        return 'error' in result ? status(400, result) : result;
    }, { body: t.Object({ id: t.String() }) })

    .get('/api/auth/approvals', async ({ cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        return {
            approvals: pendingApprovals(user.id).map(([id, { target, ip }]) => ({
                id,
                ip,
                app: appDB.get(target.clientId)?.name,
                redirectHost: new URL(target.redirectURI).origin
            }))
        };
    }, { cookie: t.Cookie({ session: t.String() }) })

    .post('/api/auth/approvals', async ({ body, cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        const approval = getApproval(body.id);
        if (!approval || approval.userId !== user.id || approval.approved !== undefined) return status(400, { error: 'this login expired' });

        approval.approved = body.approve;
        return {};
    }, { body: t.Object({ id: t.String(), approve: t.Boolean() }), cookie: t.Cookie({ session: t.String() }) })

    .post('/api/auth/logout', async ({ cookie: { session, uid } }) => {
        const user = userDB.getSession(session.value);

        if (user) userDB.endSession(user, session.value);

        session.value = '';
        session.httpOnly = true;
        session.path = '/';
        session.sameSite = 'lax';
        session.maxAge = 0;
        session.secure = true;

        uid.value = '';
        uid.httpOnly = true;
        uid.path = '/';
        uid.sameSite = 'lax';
        uid.maxAge = 0;
        uid.secure = true;

        return {};
    }, { cookie: t.Cookie({ session: t.String(), uid: t.Optional(t.String()) }) })

export default auth;
