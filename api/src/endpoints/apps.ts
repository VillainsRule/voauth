import crypto from 'node:crypto';

import Elysia, { status, t } from 'elysia';

import appDB from '../db/impl/AppDB.js';
import userDB from '../db/impl/UserDB.js';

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

        const id = crypto.randomBytes(8).toString('hex');
        if (appDB.get(id)) return status(500, { error: 'app ID collision, please try again' });

        const app = appDB.add({
            id,
            ownerId: user.id,
            name: body.name,
            url: body.url,
            secret: crypto.randomBytes(12).toString('hex'),
            redirectURIs: []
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

        appDB.update(body.id, { name: body.name, url: body.url });

        return {};
    }, { body: t.Object({ id: t.String(), name: t.String(), url: t.String() }) })

    .post('/api/v1/apps/delete', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        const users = userDB.getAll();
        users.forEach((u) => u && u.connectedIds.includes(app.id) && userDB.update(u.id, { connectedIds: u.connectedIds.filter(i => i !== app.id) }));
        appDB.remove(body.id);

        return {};
    }, { body: t.Object({ id: t.String() }) })

    .post('/api/v1/apps/info', ({ body, user }) => {
        const app = appDB.get(body.id);
        if (!app) return status(404, { error: 'app not found' });
        if (app.ownerId !== user.id) return status(403, { error: 'you do not own this app' });

        return { app };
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

export default apps;