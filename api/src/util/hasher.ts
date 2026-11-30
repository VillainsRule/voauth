import crypto from 'node:crypto';

export const PASSWORD_MIN = 6;
export const PASSWORD_MAX = 48;

export const passwordError = (password: string): string | null => {
    if (password.length < PASSWORD_MIN) return `password must be at least ${PASSWORD_MIN} characters`;
    if (password.length > PASSWORD_MAX) return `password must be at most ${PASSWORD_MAX} characters`;
    return null;
}

const Hasher = {
    encode: (string: string): string => {
        const salt = crypto.randomBytes(16).toString('hex');
        const derivedKey = crypto.scryptSync(string, salt, 64);
        return salt + ':' + derivedKey.toString('hex');
    },
    matches: (input: string, against: string): boolean => {
        const [salt, key] = against.split(':');
        if (!salt || !key) return false;
        const derivedKey = crypto.scryptSync(input, salt, 64);
        const expected = Buffer.from(key, 'hex');
        return expected.length === derivedKey.length && crypto.timingSafeEqual(derivedKey, expected);
    }
};

export default Hasher;