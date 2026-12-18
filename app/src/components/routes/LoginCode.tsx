import { useEffect, useRef, useState } from 'preact/hooks';

import { Button } from '@/components/ui/button';

import Shell from '../Shell';

import api, { errorFrom } from '@/lib/eden';

const LoginCode = () => {
    const [login, setLogin] = useState<{ code: string, expiresAt: number } | null>(null);
    const [now, setNow] = useState(Date.now());
    const [error, setError] = useState('');

    const buttonRef = useRef<HTMLButtonElement>(null);

    const secondsLeft = login ? Math.max(0, Math.ceil((login.expiresAt - now) / 1000)) : 0;

    const generate = () => api.auth.code.post().then((res) => {
        if (!res.data) return setError(errorFrom(res));

        setError('');
        setNow(Date.now());
        setLogin({ code: res.data.code, expiresAt: Date.now() + res.data.expiresIn });
    });

    useEffect(() => buttonRef.current?.focus(), []);

    useEffect(() => {
        if (!login) return;

        const interval = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(interval);
    }, [login]);

    return (
        <Shell>
            <div className='flex flex-col flex-1 w-full px-2 pb-4'>
                <h1 className='text-3xl font-bold tracking-tight mb-2'>login code</h1>
                <p className='text-sm text-muted-foreground mb-8'>use this code to authorize apps on shared devices. it doesn't sign you into voauth.</p>

                <div className='flex flex-col flex-1 items-center justify-center gap-4 rounded-xl bg-card ring-1 ring-foreground/10 p-8'>
                    {secondsLeft > 0 && <>
                        <p className='text-5xl font-bold font-mono tracking-[0.2em] pl-[0.2em]'>{login!.code}</p>
                        <p className='text-sm text-muted-foreground'>expires in {secondsLeft}s</p>
                    </>}

                    {login && secondsLeft === 0 && <p className='text-sm text-muted-foreground'>code expired</p>}

                    <Button ref={buttonRef} variant='outline' className='focus:border-ring focus:ring-3 focus:ring-ring/50' onClick={generate}>{login ? 'refresh code' : 'get code'}</Button>

                    {error && <p className='text-destructive text-sm'>{error}</p>}
                </div>
            </div>
        </Shell>
    );
}

export default LoginCode;
