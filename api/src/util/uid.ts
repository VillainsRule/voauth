import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const keyPath = path.join(import.meta.dirname, '..', '..', 'db', 'uid.key');

if (!fs.existsSync(keyPath)) {
    fs.mkdirSync(path.dirname(keyPath), { recursive: true });
    fs.writeFileSync(keyPath, crypto.randomBytes(32).toString('hex'), { mode: 0o600 });
}

const key = fs.readFileSync(keyPath, 'utf-8');

const mac = (id: string): Buffer => crypto.createHmac('sha256', key).update(id).digest();

export const signUID = (id: number): string => `${id}.${mac(String(id)).toString('base64url')}`;

export const readUID = (value?: string): number | undefined => {
    if (typeof value !== 'string') return undefined;

    const [id, signature] = value.split('.');
    if (!id || !signature) return undefined;

    const given = Buffer.from(signature, 'base64url');
    const expected = mac(id);
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return undefined;

    return Number(id);
}
