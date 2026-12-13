import Shell from '../Shell';

const gridMask = 'radial-gradient(ellipse 70% 60% at 50% 50%, black 0%, transparent 100%)';

const Home = () => (
    <Shell>
        <div className='relative flex flex-1 flex-col items-center justify-center gap-3 text-center py-10'>
            <div
                className='pointer-events-none absolute inset-0'
                style={{
                    backgroundImage: 'linear-gradient(rgba(128,128,128,0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(128,128,128,0.18) 1px, transparent 1px)',
                    backgroundSize: '56px 56px',
                    maskImage: gridMask,
                    WebkitMaskImage: gridMask
                }}
            />

            <h1 className='relative bg-linear-to-b from-foreground to-foreground/50 bg-clip-text text-5xl sm:text-7xl font-bold tracking-tighter text-transparent pb-2'>
                hi, {window.props.user?.username}.
            </h1>

            <p className='relative text-lg font-medium text-muted-foreground'>welcome to voauth.</p>
        </div>
    </Shell>
);

export default Home;
