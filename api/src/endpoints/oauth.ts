import crypto from 'node:crypto';

import Elysia, { t } from 'elysia';

import appDB from '../db/impl/AppDB.js';
import userDB from '../db/impl/UserDB.js';

import { getSSRBody } from '../util/ssr.js';

import type { DBApp, DBUser } from '../../../types';

const codeStore = new Map<string, { user: string, clientId: string, redirectURI: string, expiresAt: number }>();

const redirectURIMatches = (registered: string, incoming: string): boolean => {
    try {
        const r = new URL(registered);
        const i = new URL(incoming);
        return r.protocol === i.protocol &&
            r.hostname === i.hostname &&
            r.port === i.port &&
            r.pathname === i.pathname;
    } catch {
        return false;
    }
}

const canSignIn = (app: DBApp, userId: number): boolean => app.access !== 'list' || app.ownerId === userId || !!app.allowedUsers?.includes(userId);

const connect = (user: DBUser, app: DBApp): void => {
    if (user.connectedIds.includes(app.id)) return;

    userDB.update(user.id, { connectedIds: [...user.connectedIds, app.id] });
    if (app.installs !== undefined) appDB.update(app.id, { installs: app.installs + 1 });
}

const oauth = new Elysia({ name: 'oauth' })
    .get('/oauth/v1', async ({ cookie, query }) => {
        const { client_id, redirect_uri, state } = query;
        if (!client_id || !redirect_uri) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: 'missing client_id or redirect_uri' } });

        const returnParams = new URLSearchParams({ client_id, redirect_uri });
        if (state) returnParams.set('state', state);
        const loginLink = `/auth?${new URLSearchParams({ to: `/oauth/v1?${returnParams}` })}`;

        const session = cookie.session?.value;
        if (!session) return new Response(null, { status: 302, headers: { Location: loginLink } });

        const app = appDB.get(client_id);
        if (!app) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: 'invalid client_id' } });
        if (!app.redirectURIs.some(uri => redirectURIMatches(uri, redirect_uri))) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: 'redirect_uri not registered for this client_id' } });

        const user = userDB.getSession(session);
        if (!user) return new Response(null, { status: 302, headers: { Location: loginLink } });
        if (!canSignIn(app, user.id)) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: `this app only lets in specific people, and @${user.username} isn't one of them :(` } });

        if (!user.connectedIds.includes(client_id)) {
            try {
                const redirectHost = new URL(redirect_uri).origin;
                const owner = userDB.get(app.ownerId);
                return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { app: { id: app.id, name: app.name, url: app.url, owner: owner?.username }, loginLink, redirectHost } });
            } catch {
                return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: 'invalid redirect_uri' } });
            }
        }

        const now = Date.now();
        for (const [c, info] of codeStore) if (info.expiresAt < now) codeStore.delete(c);

        const code = crypto.randomBytes(16).toString('hex');
        codeStore.set(code, { user: session, clientId: client_id, redirectURI: redirect_uri, expiresAt: now + 5 * 60 * 1000 });

        const redirectURL = new URL(redirect_uri);
        redirectURL.searchParams.set('code', code);
        if (state) redirectURL.searchParams.set('state', state);

        return new Response(null, {
            status: 302,
            headers: { Location: redirectURL.toString() }
        });
    }, { query: t.Object({ client_id: t.Optional(t.String()), redirect_uri: t.Optional(t.String()), state: t.Optional(t.String()) }), cookie: t.Cookie({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }) })

    .post('/api/v1/oauth/authorize', ({ body, cookie }) => {
        const session = cookie.session?.value;
        if (!session) return { error: 'not logged in' };

        const app = appDB.get(body.appId);
        if (!app) return { error: 'invalid app ID' };

        const user = userDB.getSession(session);
        if (!user) return { error: 'invalid session' };
        if (!canSignIn(app, user.id)) return { error: 'you are not allowed to use this app' };

        connect(user, app);

        return { success: true };
    }, { body: t.Object({ appId: t.String() }), cookie: t.Cookie({ session: t.String() }), detail: { hide: true } })

    .post('/api/v1/oauth/validate', ({ body }) => {
        const app = appDB.get(body.appId);
        if (!app) return { error: 'invalid app ID' };

        const secretA = Buffer.from(app.secret);
        const secretB = Buffer.from(body.appSecret);
        if (secretA.length !== secretB.length || !crypto.timingSafeEqual(secretA, secretB)) return { error: 'invalid client_secret' };

        const codeInfo = codeStore.get(body.code);
        if (!codeInfo) return { error: 'invalid code' };

        if (codeInfo.clientId !== body.appId) return { error: 'code not valid for this app' };

        codeStore.delete(body.code);

        if (codeInfo.expiresAt < Date.now()) return { error: 'code expired' };

        if (typeof body.redirectURI === 'string' && body.redirectURI !== codeInfo.redirectURI) return { error: 'redirect_uri does not match the one this code was issued for' };

        const user = userDB.getSession(codeInfo.user);
        if (!user) return { error: 'user does not exist in database' };
        if (!canSignIn(app, user.id)) return { error: 'user is not allowed to use this app' };

        connect(user, app);

        return { success: true, user: { id: user.id, username: user.username }, access: app.access ?? 'anyone' };
    }, { body: t.Object({ appId: t.String(), appSecret: t.String(), code: t.String(), redirectURI: t.Optional(t.String()) }), detail: { hide: true } })

export default oauth;