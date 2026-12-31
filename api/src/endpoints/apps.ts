import crypto from 'node:crypto';

import Elysia, { status, t } from 'elysia';

import appDB from '../db/impl/AppDB.js';
import userDB from '../db/impl/UserDB.js';

import { revokeLockedOutKeys } from './keys.js';

import { keyVersionOf, MAX_VERSION, signingKeysFor } from '../util/apiKey.js';
import { createLimiter } from '../util/ratelimit.js';

const addUserLimiter = createLimiter(20, 60 * 1000);

const isHttpURL = (value: string): boolean => {
    try {
        const { protocol } = new URL(value);
        return protocol === 'https:' || protocol === 'http:';
    } catch {
        return false;
    }
}

const apps = new Elysia()
    .guard({ detail: { hide: true } })

    .resolve(({ cookie }) => {
        if (cookie.session && typeof cookie.session.value === 'string') {
            const user = userDB.getSession(cookie.session.value);
            if (user) return { user };
        }

        return status(401, { error: 'not logged in' });
    })

    .post('/api/v1/apps', ({ body, user }) => {
        if (body.name.length < 2) return status(400, { error: 'app name too short' });
        if (body.name.length > 24) return status(413, { error: 'app name too long' });

        if (body.url.length < 12) return status(400, { error: 'app url too short' });
        if (body.url.length > 100) return status(413, { error: 'app url too long' });
        if (!isHttpURL(body.url)) return status(400, { error: 'invalid app url' });

        const id = crypto.randomInt(10_000_000_000, 100_000_000_000).toString();
        if (appDB.get(id)) return status(500, { error: 'app ID collision, please try again' });

        const app = appDB.add({
            id,
            ownerId: user.id,
            name: body.name,
            url: body.url,
            secret: crypto.randomBytes(12).toString('hex'),
            redirectURIs: [],
            installs: 0
        });

        return { app: { id: app.id } };
    }, { body: t.Object({ name: t.String(), url: t.String() }) })

    .patch('/api/v1/apps', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        if (body.name.length > 24) return status(413, { error: 'app name too long' });
        if (body.name.length < 2) return status(400, { error: 'app name too short' });

        if (body.url.length > 100) return status(413, { error: 'app url too long' });
        if (body.url.length < 12) return status(400, { error: 'app url too short' });

        if (!isHttpURL(body.url)) return status(400, { error: 'invalid app url' });

        if (body.icon && body.icon.length > 300) return status(413, { error: 'icon url too long' });
        if (body.icon && !isHttpURL(body.icon)) return status(400, { error: 'invalid icon url' });

        appDB.update(body.id, { name: body.name, url: body.url, icon: body.icon ?? app.icon ?? '' });

        return {};
    }, { body: t.Object({ id: t.String(), name: t.String(), url: t.String(), icon: t.Optional(t.String()) }) })

    .post('/api/v1/apps/delete', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        const users = userDB.getAll();
        users.forEach((u) => u && u.connectedIds.includes(app.id) && userDB.update(u.id, { connectedIds: u.connectedIds.filter(i => i !== app.id) }));
        appDB.remove(body.id);
        revokeLockedOutKeys(body.id);

        return {};
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/info', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        const installs = app.installs ?? userDB.getAll().filter((u) => u?.connectedIds.includes(app.id)).length;
        if (app.installs === undefined) appDB.update(app.id, { installs });

        const users = (app.allowedUsers || []).flatMap((userId) => {
            const allowed = userDB.get(userId);
            return allowed ? [{ id: allowed.id, username: allowed.username }] : [];
        });

        return { app, installs, users };
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/redirectURIs', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        if (body.uris.length > 20) return status(413, { error: 'too many redirect uris' });
        if (body.uris.some(u => u.length > 200 || !isHttpURL(u))) return status(400, { error: 'invalid redirect uri' });

        appDB.update(body.id, { redirectURIs: body.uris });

        return {};
    }, { body: t.Object({ id: t.String(), uris: t.Array(t.String()) }) })

    .post('/api/v1/apps/secret', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        const secret = crypto.randomBytes(12).toString('hex');
        appDB.update(body.id, { secret });

        return { secret };
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/keys', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        return { keys: signingKeysFor(app) };
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/keys/rotate', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        if (keyVersionOf(app) >= MAX_VERSION) return status(400, { error: 'signing key limit reached' });

        appDB.update(body.id, { keyVersion: keyVersionOf(app) + 1 });

        return { keys: signingKeysFor(appDB.get(body.id)!) };
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/access', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        appDB.update(body.id, { access: body.access });
        revokeLockedOutKeys(body.id);

        return {};
    }, { body: t.Object({ id: t.String(), access: t.Union([t.Literal('anyone'), t.Literal('list')]) }) })

    .post('/api/v1/apps/users/add', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        if (addUserLimiter.hit(String(user.id))) return status(429, { error: 'too many attempts, please try again later' });

        const target = userDB.getLink('username', body.username);
        if (!target) return status(404, { error: 'no user with that username' });
        if (target.id === app.ownerId) return status(400, { error: 'you can always sign in to your own app' });

        const allowed = app.allowedUsers || [];
        if (allowed.includes(target.id)) return status(400, { error: 'they\'re already on the list' });
        if (allowed.length >= 100) return status(413, { error: 'too many users' });

        appDB.update(body.id, { allowedUsers: [...allowed, target.id] });

        return { user: { id: target.id, username: target.username } };
    }, { body: t.Object({ id: t.String(), username: t.String() }) })

    .post('/api/v1/apps/users/remove', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        appDB.update(body.id, { allowedUsers: (app.allowedUsers || []).filter((i) => i !== body.userId) });
        revokeLockedOutKeys(body.id);

        return {};
    }, { body: t.Object({ id: t.String(), userId: t.Number() }) })

export default apps;