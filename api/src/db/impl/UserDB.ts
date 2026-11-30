import crypto from 'node:crypto';

import LinkedDB from '../LinkedDB';

import { DBUser } from '../../../../types';

const linkedKeys = [
    { prop: 'username', type: 'string' },
    { prop: 'sessions', type: 'string' }
] as const;

export const SESSION_TTL = 1000 * 60 * 60 * 24 * 14;

export const sessionIssuedAt = (token: string): number => {
    const dot = token.indexOf('.');
    if (dot < 1) return 0;
    const ts = parseInt(token.slice(0, dot), 36);
    return Number.isFinite(ts) ? ts : 0;
}

const isFresh = (token: string): boolean => sessionIssuedAt(token) + SESSION_TTL > Date.now();

export class UserDB extends LinkedDB<DBUser, typeof linkedKeys> {
    constructor() {
        super('users.db', linkedKeys);
    }

    getSession(token?: string | null): DBUser | undefined {
        if (!token || typeof token !== 'string') return undefined;

        const user = this.getLink('sessions', token);
        if (!user) return undefined;
        if (isFresh(token)) return user;

        this.update(user.id, { sessions: user.sessions.filter(isFresh) });
        return undefined;
    }

    createSession(user: DBUser): string {
        const token = `${Date.now().toString(36)}.${crypto.randomBytes(32).toString('hex')}`;
        this.update(user.id, { sessions: [...user.sessions.filter(isFresh), token] });
        return token;
    }
}

const userDB = new UserDB();
export default userDB;
