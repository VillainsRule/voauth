import crypto from 'node:crypto';

import LinkedDB from '../LinkedDB';
import dbscDB from './DBSCDB';

import { DBUser } from '../../../../types';

const linkedKeys = [
    { prop: 'username', type: 'string' },
    { prop: 'sessions', type: 'string' }
] as const;

export const SESSION_TTL = 1000 * 60 * 60 * 24 * 14;
export const BOUND_TTL = 1000 * 60 * 10;

const RETIRE_GRACE = 1000 * 60;

const bindingIdOf = (token: string): string | undefined => token.split('.')[2];
const bindingOf = (token: string) => {
    const id = bindingIdOf(token);
    return id ? dbscDB.get(id) : dbscDB.getLink('loginToken', token);
}

export const sessionIssuedAt = (token: string): number => {
    const dot = token.indexOf('.');
    if (dot < 1) return 0;
    const ts = parseInt(token.slice(0, dot), 36);
    return Number.isFinite(ts) ? ts : 0;
}

const isFresh = (token: string): boolean => {
    const bound = !!bindingIdOf(token);
    if (sessionIssuedAt(token) + (bound ? BOUND_TTL : SESSION_TTL) <= Date.now()) return false;

    const binding = bindingOf(token);
    return bound ? !!binding : !binding || binding.createdAt + RETIRE_GRACE > Date.now();
}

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

    createSession(user: DBUser, bindingId?: string): string {
        const token = `${Date.now().toString(36)}.${crypto.randomBytes(32).toString('hex')}${bindingId ? `.${bindingId}` : ''}`;
        this.update(user.id, { sessions: [...user.sessions.filter(isFresh), token] });
        return token;
    }

    watchSession(token: string): () => DBUser | undefined {
        const userId = this.getSession(token)?.id;

        return () => {
            const binding = bindingOf(token);
            if (!binding) return this.getSession(token);
            return binding.userId === userId && binding.expiresAt > Date.now() ? this.get(binding.userId) : undefined;
        };
    }

    endSession(user: DBUser, token: string): void {
        const binding = bindingOf(token);
        if (binding) dbscDB.remove(binding.id);

        this.update(user.id, { sessions: user.sessions.filter(s => s !== token && (!binding || (s !== binding.loginToken && bindingIdOf(s) !== binding.id))) });
    }

    endOtherSessions(user: DBUser, token: string): void {
        const keptId = bindingOf(token)?.id;
        for (const binding of dbscDB.getLinks('userId', user.id)) if (binding.id !== keptId) dbscDB.remove(binding.id);

        this.update(user.id, { sessions: [token] });
    }
}

const userDB = new UserDB();
export default userDB;
