import crypto from 'node:crypto';

import type { DBUser } from '../../../types';

export const LOGIN_CODE_TTL = 60 * 1000;

const MAX_ATTEMPTS = 5;

const APPROVAL_TTL = 60 * 1000;

type Target = { clientId: string, redirectURI: string, state?: string | undefined };
type Approval = { userId: DBUser['id'], target: Target, ip: string, expiry: number, approved?: boolean };

const codes = new Map<DBUser['id'], { code: string, expiry: number, attempts: number }>();
const approvals = new Map<string, Approval>();

export const createLoginCode = (userId: DBUser['id']): string => {
    const code = crypto.randomInt(1_000_000).toString().padStart(6, '0');
    codes.set(userId, { code, expiry: Date.now() + LOGIN_CODE_TTL, attempts: 0 });
    return code;
}

export const clearLoginCode = (userId: DBUser['id']): void => {
    codes.delete(userId);
    for (const [id, approval] of approvals) if (approval.userId === userId) approvals.delete(id);
}

export const consumeLoginCode = (userId: DBUser['id'], input: string): boolean => {
    const entry = codes.get(userId);
    if (!entry || !/^\d{6}$/.test(input)) return false;

    const matches = entry.expiry > Date.now() && crypto.timingSafeEqual(Buffer.from(input), Buffer.from(entry.code));
    if (matches || entry.expiry <= Date.now() || ++entry.attempts >= MAX_ATTEMPTS) codes.delete(userId);

    return matches;
}

export const createApproval = (userId: DBUser['id'], target: Target, ip: string): string => {
    for (const [id, approval] of approvals) if (approval.expiry <= Date.now()) approvals.delete(id);

    const id = crypto.randomBytes(16).toString('hex');
    approvals.set(id, { userId, target, ip, expiry: Date.now() + APPROVAL_TTL });
    return id;
}

export const getApproval = (id: string): Approval | undefined => {
    const approval = approvals.get(id);
    return approval && approval.expiry > Date.now() ? approval : undefined;
}

export const removeApproval = (id: string): void => void approvals.delete(id);

export const pendingApprovals = (userId: DBUser['id']) => [...approvals].filter(([, a]) => a.userId === userId && a.approved === undefined && a.expiry > Date.now());
