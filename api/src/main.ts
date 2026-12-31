import Elysia, { status, t } from 'elysia';
import openapi from '@elysiajs/openapi';

import fs from 'node:fs';
import path from 'node:path';

import mime from 'mime/lite';

import apps from './endpoints/apps';
import auth from './endpoints/auth';
import dbsc from './endpoints/dbsc';
import home from './endpoints/home.js';
import keys from './endpoints/keys.js';
import oauth from './endpoints/oauth.js';
import passkeys from './endpoints/passkeys';

import userDB from './db/impl/UserDB';

import { getLLMsDoc, origin } from './util/llms.js';
import { getSSRBody } from './util/ssr.js';

const distDir = path.resolve(import.meta.dirname, '../../app/dist');

const files = new Elysia({ name: 'files' });

const assetDir = path.join(distDir, 'a');
const assets = fs.readdirSync(assetDir);

for (const a of assets) files.get(`/a/${a}`, () => new Response(
    fs.createReadStream(path.join(assetDir, a)),
    { headers: { 'content-type': mime.getType(a) || 'application/octet-stream' } }
), { detail: { hide: true } });

const app = new Elysia({ serve: { maxRequestBodySize: 1024 * 1024 * 0.05 } })
    .onRequest(({ request }) => {
        const type = request.headers.get('content-type');
        if (type && !type.startsWith('application/json')) return status(415, { error: 'requests must be JSON' });
        return undefined;
    })
    .use(openapi({
        path: '/docs/generated',
        documentation: {
            info: {
                title: 'voauth docs',
                version: 'v1',
                description: `so, how does this voauth thing work?\n\nmarkdown for LLMs: ${origin}/llms.md`
            },
            servers: [{ url: origin }],
            paths: {
                '/oauth/v1': {
                    get: {
                        summary: 'send the user to voauth',
                        description: `redirect them to the link below\n\n\`${origin}/oauth/v1?client_id=CLIENT_ID&redirect_uri=REDIRECT_URI&state=STATE\`\n\n**get the code:** once voauth authorizes them, they end up on the redirect_uri`,
                        parameters: [
                            { in: 'query', name: 'client_id', required: true, schema: { type: 'string' }, description: 'this app\'s id' },
                            { in: 'query', name: 'redirect_uri', required: true, schema: { type: 'string' }, description: 'after auth, the user is redirected here with a code. this comes from the oauth2 page, where all URIs must be whitelisted' },
                            { in: 'query', name: 'state', required: false, schema: { type: 'string' }, description: '(optional) a random string to prevent CSRF or to maintain some form of state, which is passed to the redirect_uri' }
                        ],
                        responses: {
                            302: {
                                description: '**get the code:** once voauth authorizes them, they end up on the redirect_uri, like `REDIRECT_URI?code=abc123&state=STATE`',
                                headers: {
                                    Location: { description: '`code` can be exchanged once; expires after 5 minutes. `state` is (optional) the string you sent', schema: { type: 'string' } }
                                }
                            }
                        }
                    }
                }
            }
        },
        provider: 'scalar',
        scalar: {
            url: '/docs/generated/json',
            agent: { disabled: true },
            mcp: { disabled: true },
            hideClientButton: true,
            telemetry: false,
            withDefaultFonts: false,
            hideDarkModeToggle: true,
            darkMode: true,
            forceDarkModeState: 'dark',
            showSidebar: false,
            metaData: {
                title: 'voauth docs',
                description: 'Documentation for this voauth instance',
                ogDescription: 'Documentation for this voauth instance'
            },
            defaultHttpClient: {
                targetKey: 'shell',
                clientKey: 'curl'
            },
            showDeveloperTools: 'never',
            expandAllResponses: true,
            documentDownloadType: 'json',
            persistAuth: true,
            theme: 'none',
            customCss: fs.readFileSync(path.join(import.meta.dirname, 'docs.css'), 'utf-8')
        }
    }))
    .get('/', ({ cookie }) => {
        const user = userDB.getSession(cookie.session?.value);
        return user ? Response.redirect('/home') : getSSRBody(cookie.session?.value, cookie.uid?.value);
    }, { detail: { hide: true }, cookie: t.Object({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }) })
    .get('/auth/login', Response.redirect('/auth'), { detail: { hide: true } })
    .get('/auth/join', Response.redirect('/auth'), { detail: { hide: true } })
    .get('/*', ({ cookie }) => getSSRBody(cookie.session?.value, cookie.uid?.value), { detail: { hide: true }, cookie: t.Object({ session: t.Optional(t.String()), uid: t.Optional(t.String()) }) })
    .get('/favicon.ico', () => new Response(
        fs.createReadStream(path.join(import.meta.dirname, '..', '..', 'app', 'public', 'favicon.ico')),
        { headers: { 'cache-control': 'public, max-age=31536000, immutable, no-transform', 'content-type': 'image/x-icon' } }
    ), { detail: { hide: true } })
    .get('/robots.txt', () => new Response('User-agent: *\nDisallow: /', { headers: { 'Content-Type': 'text/plain' } }), { detail: { hide: true } })
    .get('/llms.md', getLLMsDoc, { detail: { hide: true } })
    .use(files)
    .use(apps)
    .use(auth)
    .use(dbsc)
    .use(home)
    .use(oauth)
    .use(keys)
    .use(passkeys)
    .get('/api/status', () => new Response('OK'), { detail: { summary: 'health check', description: 'returns OK if voauth is ok 👍' } })
    .listen(4466, () => console.log(`voauth -> ${process.env.RP_ID !== 'localhost' ? `https://${process.env.RP_ID}` : 'http://localhost:4466'}`));

export type App = typeof app;
