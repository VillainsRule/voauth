import crypto from 'node:crypto';

import type { DBUser } from '../../../types';

export const LOGIN_CODE_TTL = 60 * 1000;

const MAX_ATTEMPTS = 5;

const codes = new Map<DBUser['id'], { code: string, expiry: number, attempts: number }>();

export const createLoginCode = (userId: DBUser['id']): string => {
    const code = crypto.randomInt(1_000_000).toString().padStart(6, '0');
    codes.set(userId, { code, expiry: Date.now() + LOGIN_CODE_TTL, attempts: 0 });
    return code;
}

export const clearLoginCode = (userId: DBUser['id']): void => void codes.delete(userId);

export const consumeLoginCode = (userId: DBUser['id'], input: string): boolean => {
    const entry = codes.get(userId);
    if (!entry || !/^\d{6}$/.test(input)) return false;

    const matches = entry.expiry > Date.now() && crypto.timingSafeEqual(Buffer.from(input), Buffer.from(entry.code));
    if (matches || entry.expiry <= Date.now() || ++entry.attempts >= MAX_ATTEMPTS) codes.delete(userId);

    return matches;
}
