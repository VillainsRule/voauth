import Shell from '../Shell';

const ApiDocs = () => (
    <Shell isPublic fill>
        <div className='flex flex-col flex-1 min-h-0 w-full px-2 pb-4'>
            <h1 className='text-3xl font-bold tracking-tight mb-6'>docs</h1>
            <iframe src='/docs/generated' title='voauth docs' className='flex-1 w-full min-h-0 rounded-xl bg-card ring-1 ring-foreground/10' />
        </div>
    </Shell>
);

export default ApiDocs;
