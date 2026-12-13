import Elysia, { status, t } from 'elysia';

import appDB from '../db/impl/AppDB.js';
import passkeyDB from '../db/impl/PasskeyDB.js';
import userDB from '../db/impl/UserDB.js';

import type { DBPasskey } from '../../../types';

const home = new Elysia({ name: 'home' })
    .guard({ detail: { hide: true } })

    .get('/api/v2/home', async ({ cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        const passkeys = user.passkeyIds.map(e => passkeyDB.get(e)).filter((e): e is DBPasskey => e !== undefined).map((pk) => {
            return {
                id: pk.id,
                name: pk.name,
                transports: pk.transports,
                lastUsed: pk.lastUsed
            }
        });

        const apps = appDB.getLinks('ownerId', user.id).map(a => ({ id: a.id, name: a.name, url: a.url, icon: a.icon }));

        return { apps, passkeys };
    }, { cookie: t.Cookie({ session: t.String() }) })

    .post('/api/auth/passkeys/delete', async ({ body, cookie: { session } }) => {
        const user = userDB.getSession(session.value);
        if (!user) return status(401, { error: 'not logged in' });

        const passkey = passkeyDB.get(body.id);
        if (!passkey || passkey.userId !== user.id || !user.passkeyIds.includes(body.id)) return status(404, { error: 'passkey not found' });

        passkeyDB.remove(body.id);
        userDB.update(user.id, { passkeyIds: user.passkeyIds.filter(i => i !== body.id) });

        return {};
    }, { body: t.Object({ id: t.String() }), cookie: t.Cookie({ session: t.String() }) })

export default home;