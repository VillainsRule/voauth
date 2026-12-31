import crypto from 'node:crypto';

import Elysia, { status, t } from 'elysia';

import appDB from '../db/impl/AppDB.js';
import userDB from '../db/impl/UserDB.js';

import { getSSRBody } from '../util/ssr.js';

import type { DBApp, DBUser } from '../../../types';

const codeStore = new Map<string, { getUser: () => DBUser | undefined, clientId: string, redirectURI: string, expiresAt: number }>();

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

export const canSignIn = (app: DBApp, userId: number): boolean => app.access !== 'list' || app.ownerId === userId || !!app.allowedUsers?.includes(userId);

const connect = (user: DBUser, app: DBApp): void => {
    if (user.connectedIds.includes(app.id)) return;

    userDB.update(user.id, { connectedIds: [...user.connectedIds, app.id] });
    if (app.installs !== undefined) appDB.update(app.id, { installs: app.installs + 1 });
}

const issueRedirect = (getUser: () => DBUser | undefined, clientId: string, redirectURI: string, state?: string): string => {
    const now = Date.now();
    for (const [c, info] of codeStore) if (info.expiresAt < now) codeStore.delete(c);

    const code = crypto.randomBytes(16).toString('hex');
    codeStore.set(code, { getUser, clientId, redirectURI, expiresAt: now + 5 * 60 * 1000 });

    const redirectURL = new URL(redirectURI);
    redirectURL.searchParams.set('code', code);
    if (state) redirectURL.searchParams.set('state', state);

    return redirectURL.toString();
}

type OAuthTarget = { clientId: string, redirectURI: string, state?: string | undefined };

const consentStore = new Map<string, OAuthTarget & { userId: number, expiresAt: number }>();

const loginLinkFor = ({ clientId, redirectURI, state }: OAuthTarget): string => {
    const returnParams = new URLSearchParams({ client_id: clientId, redirect_uri: redirectURI });
    if (state) returnParams.set('state', state);
    return `/auth?${new URLSearchParams({ to: `/oauth/v1?${returnParams}` })}`;
}

export const findTargetApp = (userId: number, { clientId, redirectURI }: OAuthTarget): DBApp | { error: string } => {
    const app = appDB.get(clientId);
    if (!app || !app.redirectURIs.some(uri => redirectURIMatches(uri, redirectURI))) return { error: 'invalid client_id or redirect_uri' };
    if (!canSignIn(app, userId)) return { error: 'this app only lets in specific people' };
    return app;
}

export const requestConsent = (userId: number, target: OAuthTarget) => {
    const app = findTargetApp(userId, target);
    if ('error' in app) return app;

    const now = Date.now();
    for (const [t, info] of consentStore) if (info.expiresAt < now) consentStore.delete(t);

    const ticket = crypto.randomBytes(16).toString('hex');
    consentStore.set(ticket, { ...target, userId, expiresAt: now + 60 * 1000 });

    return { redirect: `/oauth/v1?${new URLSearchParams({ ticket })}` };
}

const oauth = new Elysia({ name: 'oauth' })
    .get('/oauth/v1', async ({ cookie, query }) => {
        const { client_id, redirect_uri, state, ticket } = query;

        if (ticket) {
            const info = consentStore.get(ticket);
            const app = info && info.expiresAt > Date.now() ? findTargetApp(info.userId, info) : { error: 'this request expired, please start again with a new code' };
            if (!info || 'error' in app) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: app });

            return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { app: { id: app.id, name: app.name, url: app.url, owner: userDB.get(app.ownerId)?.username }, loginLink: loginLinkFor(info), redirectHost: new URL(info.redirectURI).origin, ticket, username: userDB.get(info.userId)?.username } });
        }

        if (!client_id || !redirect_uri) return getSSRBody(cookie.session?.value, cookie.uid?.value, { oauth: { error: 'missing client_id or redirect_uri' } });

        const loginLink = loginLinkFor({ clientId: client_id, redirectURI: redirect_uri, state });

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

        return new Response(null, {
            status: 302,
            headers: { Location: issueRedirect(userDB.watchSession(session), client_id, redirect_uri, state) }
        });
    }, { query: t.Object({ client_id: t.Optional(t.String()), redirect_uri: t.Optional(t.String()), state: t.Optional(t.String()), ticket: t.Optional(t.String()) }), cookie: t.Cookie({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }), detail: {} })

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

    .post('/api/v1/oauth/consent', ({ body }) => {
        const info = consentStore.get(body.ticket);
        consentStore.delete(body.ticket);
        if (!info || info.expiresAt < Date.now()) return status(400, { error: 'this request expired, please start again with a new code' });

        const app = findTargetApp(info.userId, info);
        if ('error' in app) return status(400, app);

        return { redirect: issueRedirect(() => userDB.get(info.userId), info.clientId, info.redirectURI, info.state) };
    }, { body: t.Object({ ticket: t.String() }), detail: { hide: true } })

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

        const user = codeInfo.getUser();
        if (!user) return { error: 'user does not exist in database' };
        if (!canSignIn(app, user.id)) return { error: 'user is not allowed to use this app' };

        connect(user, app);

        return { success: true, user: { id: user.id, username: user.username }, access: app.access ?? 'anyone' };
    }, {
        body: t.Object({
            appId: t.String({ description: 'this app\'s id', examples: ['CLIENT_ID'] }),
            appSecret: t.String({ description: 'the special key (from the oauth2 page) that authenticates your server with voauth', examples: ['CLIENT_SECRET'] }),
            code: t.String({ description: 'the code from the redirect', examples: ['abc123'] }),
            redirectURI: t.Optional(t.String({ description: 'the redirect_uri you sent the user with', examples: ['REDIRECT_URI'] }))
        }), detail: {
            summary: 'exchange it',
            description: 'this request should ALWAYS be sent from your server',
            responses: {
                200: {
                    description: '**you\'re done:** note that errors at this endpoint are 200 with an error field in the body...ALWAYS parse the response',
                    content: {
                        'application/json': {
                            schema: {
                                type: 'object',
                                properties: {
                                    success: { type: 'boolean' },
                                    user: { type: 'object', description: 'the id and username of whoever signed in.', properties: { id: { type: 'number' }, username: { type: 'string' } } },
                                    access: { type: 'string', enum: ['anyone', 'list'], description: 'the current access method; either "anyone" or "list"' },
                                    error: { type: 'string', description: 'present on failure with a string describing the error' }
                                }
                            },
                            examples: {
                                success: { value: { success: true, user: { id: 1, username: 'someone' }, access: 'anyone' } },
                                failure: { value: { error: 'invalid code' } }
                            }
                        }
                    }
                }
            }
        }
    })

export default oauth;