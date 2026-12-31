import crypto from 'node:crypto';

import type { DBBinding } from '../../../types';

const CHALLENGE_TTL = 1000 * 60 * 5;
const MAX_CHALLENGES = 10_000;

export const DBSC_REFRESH_PATH = '/api/auth/dbsc/refresh';
export const DBSC_REGISTER_PATH = '/api/auth/dbsc/register';

export const createChallengeStore = <T>() => {
    const challenges = new Map<string, { value: T, expiry: number }>();

    return {
        create: (value: T): string => {
            const now = Date.now();
            for (const [c, info] of challenges) {
                if (info.expiry > now && challenges.size < MAX_CHALLENGES) break;
                challenges.delete(c);
            }

            const challenge = crypto.randomBytes(32).toString('base64url');
            challenges.set(challenge, { value, expiry: now + CHALLENGE_TTL });
            return challenge;
        },
        consume: (challenge: string): T | undefined => {
            const info = challenges.get(challenge);
            challenges.delete(challenge);
            return info && info.expiry > Date.now() ? info.value : undefined;
        }
    };
}

export const registrationChallenges = createChallengeStore<{ userId: number, token: string }>();

export const registrationHeader = (userId: number, token: string): string =>
    `(ES256 RS256);path="${DBSC_REGISTER_PATH}";challenge="${registrationChallenges.create({ userId, token })}"`;

export const unquote = (value: string | null): string => value?.trim().replace(/^"(.*)"$/, '$1') ?? '';

const decode = (part: string) => JSON.parse(Buffer.from(part, 'base64url').toString());

export const readProof = (proof: string) => {
    try {
        const [head, body, signature, extra] = proof.split('.');
        if (!head || !body || !signature || extra !== undefined) return undefined;

        const header = decode(head);
        const payload = decode(body);
        if (header?.typ !== 'dbsc+jwt' || typeof payload?.jti !== 'string') return undefined;

        return {
            alg: header.alg as unknown,
            jwk: (header.jwk ?? payload.jwk) as crypto.webcrypto.JsonWebKey | undefined,
            challenge: payload.jti as string,
            data: Buffer.from(`${head}.${body}`),
            signature: Buffer.from(signature, 'base64url')
        };
    } catch {
        return undefined;
    }
}

type Proof = NonNullable<ReturnType<typeof readProof>>;

export const verifyProof = (proof: Proof, alg: DBBinding['alg'], jwk: crypto.webcrypto.JsonWebKey): boolean => {
    try {
        if (proof.alg !== alg) return false;

        const key = crypto.createPublicKey({ key: jwk, format: 'jwk' });
        const { modulusLength = 0, namedCurve } = key.asymmetricKeyDetails ?? {};

        if (alg === 'ES256') return key.asymmetricKeyType === 'ec' && namedCurve === 'prime256v1' && crypto.verify('sha256', proof.data, { key, dsaEncoding: 'ieee-p1363' }, proof.signature);
        return key.asymmetricKeyType === 'rsa' && modulusLength >= 2048 && crypto.verify('sha256', proof.data, key, proof.signature);
    } catch {
        return false;
    }
}
