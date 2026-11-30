import { useLocation } from 'wouter-preact';

import { Button } from '../ui/button.tsx';

const gridMask = 'radial-gradient(ellipse 70% 60% at 50% 45%, black 0%, transparent 100%)';

export default function Landing() {
    const [, navigate] = useLocation();

    return (
        <div className='relative flex min-h-screen w-full flex-col items-center justify-center gap-10 overflow-hidden bg-background px-6'>
            <div
                className='pointer-events-none absolute inset-0'
                style={{
                    backgroundImage: 'linear-gradient(rgba(128,128,128,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(128,128,128,0.18) 1px, transparent 1px)',
                    backgroundSize: '56px 56px',
                    maskImage: gridMask,
                    WebkitMaskImage: gridMask,
                }}
            />

            <div className='pointer-events-none absolute left-1/2 top-[40%] h-112 w-md -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/15 blur-[120px]' />

            <div className='relative flex flex-col items-center gap-3 text-center'>
                <h1 className='bg-linear-to-b from-foreground to-foreground/50 bg-clip-text text-7xl font-bold tracking-tighter text-transparent sm:text-8xl'>
                    voauth
                </h1>

                <p className='max-w-md text-lg font-medium text-muted-foreground'>
                    a unified auth system.
                </p>

                <Button size='lg' className='group gap-2 px-8 mt-2' onClick={() => navigate('/auth')}>
                    get started
                    <span className='transition-transform group-hover:translate-x-1'>→</span>
                </Button>
            </div>
        </div>
    );
}