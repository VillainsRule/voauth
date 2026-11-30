type Bucket = { count: number, reset: number };

type IPServer = { requestIP: (request: Request) => { address: string } | null } | null;

const ipHeader = process.env.IP_HEADER?.toLowerCase();

export const clientIP = (request: Request, server: IPServer): string => {
    if (ipHeader) {
        const value = request.headers.get(ipHeader);
        if (value) return value.split(',')[0]!.trim();
    }

    return server?.requestIP(request)?.address || 'unknown';
}

export const createLimiter = (limit: number, windowMs: number) => {
    const buckets = new Map<string, Bucket>();

    const current = (key: string): Bucket | undefined => {
        const bucket = buckets.get(key);
        if (bucket && bucket.reset <= Date.now()) {
            buckets.delete(key);
            return undefined;
        }
        return bucket;
    }

    const sweep = () => {
        if (buckets.size < 5000) return;
        const now = Date.now();
        for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
    }

    return {
        blocked: (key: string): boolean => (current(key)?.count ?? 0) >= limit,
        hit: (key: string): boolean => {
            sweep();
            const bucket = current(key);
            if (bucket) bucket.count++;
            else buckets.set(key, { count: 1, reset: Date.now() + windowMs });
            return (bucket?.count ?? 1) > limit;
        },
        reset: (key: string): void => void buckets.delete(key)
    };
}
