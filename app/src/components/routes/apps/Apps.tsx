import { useState } from 'preact/hooks';
import { Link } from 'wouter-preact';

import { Checkbox } from '@/components/ui/checkbox';

import Shell from '../../Shell';
import AppIcon from './AppIcon';

import { cleanLink, createApp, useHomeData } from '@/lib/account';

const Apps = () => {
    const { apps, loaded } = useHomeData();
    const [openApps, setOpenApps] = useState(!!localStorage.getItem('openApps'));

    return (
        <Shell>
            <div className='w-full px-2'>
                <h1 className='text-3xl font-bold tracking-tight mb-6'>your apps</h1>

                <div className='grid grid-cols-[repeat(auto-fill,minmax(17rem,1fr))] gap-4'>
                    {apps.map((app) => (
                        <Link key={app.id} href={'/apps/' + app.id} className='flex items-center gap-4 rounded-xl bg-card ring-1 ring-foreground/10 p-4 hover:bg-secondary transition-colors min-w-0'>
                            <AppIcon app={app} className='size-16 rounded-xl text-2xl' />

                            <div className='min-w-0'>
                                <p className='text-lg font-semibold truncate'>{app.name}</p>
                                <p className='text-sm text-muted-foreground truncate'>{cleanLink(app.url)}</p>
                            </div>
                        </Link>
                    ))}

                    {loaded && (
                        <button className='flex items-center gap-4 rounded-xl border-2 border-dashed p-4 text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer' onClick={createApp}>
                            <span className='flex items-center justify-center size-16 text-4xl font-light'>+</span>
                            <span className='text-lg'>create new</span>
                        </button>
                    )}
                </div>

                <label className='flex w-fit items-center gap-2 mt-6 text-xs text-muted-foreground cursor-pointer'>
                    <Checkbox
                        checked={openApps}
                        onCheckedChange={(checked: boolean | 'indeterminate') => {
                            if (checked === true) localStorage.setItem('openApps', '1');
                            else localStorage.removeItem('openApps');
                            setOpenApps(checked === true);
                        }}
                    />
                    open applications after login
                </label>
            </div>
        </Shell>
    );
}

export default Apps;
