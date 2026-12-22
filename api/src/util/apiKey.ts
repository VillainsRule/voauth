import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

import type { DBApp } from '../../../types';

const keyPath = path.join(import.meta.dirname, '..', '..', 'db', 'apikey.key');

if (!fs.existsSync(keyPath)) {
    fs.mkdirSync(path.dirname(keyPath), { recursive: true });
    fs.writeFileSync(keyPath, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
}

const master = Buffer.from(fs.readFileSync(keyPath, 'utf-8').trim(), 'hex');

export const EPOCH = Date.UTC(2026, 0, 1);
export const MAX_VERSION = 255;

export const keyVersionOf = (app: DBApp): number => app.keyVersion ?? 1;

export const signingKey = (appId: string, version: number): Buffer =>
    crypto.createHmac('sha256', master).update(`${appId}:${version}`).digest();

export const signingKeysFor = (app: DBApp) =>
    Array.from({ length: keyVersionOf(app) }, (_, i) => ({ version: i + 1, key: signingKey(app.id, i + 1).toString('hex') }));

export const mintKey = (appId: string, version: number, userId: number, serial: number, scopes: number, expiresAt: number): string | null => {
    const minutes = Math.ceil((expiresAt - EPOCH) / 60000);
    if (minutes < 1 || minutes > 0xffffff || userId > 0xffffffff || serial > 0xffff) return null;

    const body = Buffer.alloc(12);
    body.writeUInt8(version, 0);
    body.writeUInt32BE(userId, 1);
    body.writeUInt16BE(serial, 5);
    body.writeUInt16BE(scopes, 7);
    body.writeUIntBE(minutes, 9, 3);

    const mac = crypto.createHmac('sha256', signingKey(appId, version)).update(body).digest().subarray(0, 12);
    return 'vk_' + Buffer.concat([body, mac]).toString('base64url');
}
