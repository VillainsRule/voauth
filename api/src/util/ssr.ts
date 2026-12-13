import fs from 'node:fs';
import path from 'node:path';

import passkeyDB from '../db/impl/PasskeyDB';
import userDB from '../db/impl/UserDB';

import { readUID } from './uid';

const distDir = path.resolve(import.meta.dirname, '../../../app/dist');

const publicKey = 'public-key' as const;

export const getSSRBody = (sessionValue?: string, uidValue?: string, inputProps?: object): Response => {
    let index = fs.readFileSync(path.join(distDir, 'index.html'), 'utf-8');

    const user = userDB.getSession(sessionValue);

    const uid = readUID(uidValue);
    const resolvedUser = !user && uid !== undefined && typeof process.env.RP_ID === 'string' && userDB.get(uid);
    const allowCredentials = resolvedUser ? resolvedUser.passkeyIds.map(e => passkeyDB.get(e)).filter(e => !!e).map(e => e && ({ type: publicKey, id: e.id, transports: e.transports })) : [];

    const props = {
        user: user ? { id: user.id, username: user.username } : null,
        passkeys: { enabled: typeof process.env.RP_ID === 'string', allowCredentials }
    }

    if (inputProps) Object.assign(props, inputProps);

    const safeProps = JSON.stringify(JSON.stringify(props)).slice(1, -1).replace(/</g, '\\u003c');
    index = index.replace('__ssr_props__', () => safeProps);

    return new Response(index, { headers: { 'Content-Type': 'text/html' } });
}