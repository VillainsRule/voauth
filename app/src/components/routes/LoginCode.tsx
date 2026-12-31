import { useEffect, useRef, useState } from 'preact/hooks';

import { Button } from '@/components/ui/button';

import { RotateCw } from 'lucide-react';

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

    useEffect(() => {
        generate();
        buttonRef.current?.focus();
    }, []);

    useEffect(() => {
        if (!login) return;

        const interval = setInterval(() => setNow(Date.now()), 250);
        return () => clearInterval(interval);
    }, [login]);

    return (
        <div className='flex flex-col gap-4'>
            <div className='flex flex-col items-center justify-center gap-4 rounded-xl bg-card ring-1 ring-foreground/10 p-8'>
                    {secondsLeft > 0 && <p className='text-5xl font-bold font-mono tracking-[0.2em] pl-[0.2em]'>{login!.code}</p>}

                    <div className='flex items-center gap-2 text-sm text-muted-foreground'>
                        {secondsLeft > 0 && <span>expires in {secondsLeft}s</span>}
                        {login && secondsLeft === 0 && <span>code expired</span>}
                        <Button ref={buttonRef} variant='ghost' size='icon' className='size-6' aria-label='refresh code' onClick={generate}><RotateCw /></Button>
                    </div>

                    {error && <p className='text-destructive text-sm'>{error}</p>}
                </div>
        </div>
    );
}

export default LoginCode;
