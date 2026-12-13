import { Button } from '@/components/ui/button.tsx';

interface SaveBarProps {
    dirty: boolean;
    saving: boolean;
    revert: () => void;
    save: () => void;
}

const SaveBar = ({ dirty, saving, revert, save }: SaveBarProps) => {
    return (
        <div
            aria-hidden={!dirty}
            className={`fixed bottom-6 left-1/2 z-50 flex -translate-x-1/2 items-center gap-4 rounded-lg border bg-background py-2 pl-4 pr-2 shadow-lg transition-all duration-300 ease-out ${dirty ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-24 opacity-0'}`}
        >
            <span className='text-sm font-medium whitespace-nowrap'>unsaved changes</span>
    
            <div className='flex items-center gap-1'>
                <Button variant='ghost' className='h-8 text-xs text-muted-foreground' disabled={!dirty || saving} onClick={revert}>
                    revert
                </Button>
    
                <Button className='h-8 text-xs' disabled={!dirty || saving} onClick={save}>
                    {saving ? 'saving...' : 'save'}
                </Button>
            </div>
        </div>
    );
}

export default SaveBar;
