import Elysia, { status, t } from 'elysia';

import fs from 'node:fs';
import path from 'node:path';

import mime from 'mime/lite';

import apps from './endpoints/apps';
import auth from './endpoints/auth';
import home from './endpoints/home.js';
import keys from './endpoints/keys.js';
import oauth from './endpoints/oauth.js';
import passkeys from './endpoints/passkeys';

import userDB from './db/impl/UserDB';

import { getSSRBody } from './util/ssr.js';

const distDir = path.resolve(import.meta.dirname, '../../app/dist');

const files = new Elysia({ name: 'files' });

const assetDir = path.join(distDir, 'a');
const assets = fs.readdirSync(assetDir);

for (const a of assets) files.get(`/a/${a}`, () => new Response(
    fs.createReadStream(path.join(assetDir, a)),
    { headers: { 'content-type': mime.getType(a) || 'application/octet-stream' } }
));

const app = new Elysia({ serve: { maxRequestBodySize: 1024 * 1024 * 0.05 } })
    .onRequest(({ request }) => {
        const type = request.headers.get('content-type');
        if (type && !type.startsWith('application/json')) return status(415, { error: 'requests must be JSON' });
        return undefined;
    })
    .get('/', ({ cookie }) => {
        const user = userDB.getSession(cookie.session?.value);
        return user ? Response.redirect('/home') : getSSRBody(cookie.session?.value, cookie.uid?.value);
    }, { detail: { hide: true }, cookie: t.Object({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }) })
    .get('/auth/login', Response.redirect('/auth'))
    .get('/auth/join', Response.redirect('/auth'))
    .get('/*', ({ cookie }) => getSSRBody(cookie.session?.value, cookie.uid?.value), { detail: { hide: true }, cookie: t.Object({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }) })
    .get('/favicon.ico', () => new Response(
        fs.createReadStream(path.join(import.meta.dirname, '..', '..', 'app', 'public', 'favicon.ico')),
        { headers: { 'cache-control': 'public, max-age=31536000, immutable, no-transform', 'content-type': 'image/x-icon' } }
    ), { detail: { hide: true } })
    .get('/robots.txt', () => new Response('User-agent: *\nDisallow: /', { headers: { 'Content-Type': 'text/plain' } }), { detail: { hide: true } })
    .get('/api/status', () => new Response('OK'), { detail: { hide: true } })
    .use(files)
    .use(apps)
    .use(auth)
    .use(home)
    .use(keys)
    .use(oauth)
    .use(passkeys)
    .listen(4466, () => console.log(`voauth -> ${process.env.RP_ID !== 'localhost' ? `https://${process.env.RP_ID}` : 'http://localhost:4466'}`));

export type App = typeof app;
