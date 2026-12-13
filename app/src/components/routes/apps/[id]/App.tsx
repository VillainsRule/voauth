import { navigate } from 'wouter-preact/use-browser-location';

import { Button } from '@/components/ui/button.tsx';
import { Input } from '@/components/ui/input.tsx';

import Shell from '../../../Shell';
import AppIcon from '../AppIcon';
import SaveBar from './shared/SaveBar';
import useApp from './shared/useApp';

import { Check, Copy } from 'lucide-react';

import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import type { TargetedEvent } from 'preact';

const App = () => {
    const { id, apps, app, installs, loaded, name, setName, url, setURL, icon, setIcon, copied, copy, saving, dirty, revert, save } = useApp();

    return (
        <Shell appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'general' }}>
            <div className='w-full px-2 pb-24'>
                <h1 className='text-2xl font-bold tracking-tight'>general information</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-8'>this is how your app is displayed to the voauth world</p>

                {loaded && <>
                    <div className='flex flex-col lg:flex-row gap-10 lg:gap-12'>
                        <div className='w-40 shrink-0 space-y-2'>
                            <p className='text-sm font-semibold'>app icon</p>
                            <AppIcon app={{ name, icon }} className='size-40 rounded-xl text-5xl' />
                        </div>

                        <div className='flex-1 min-w-0 space-y-6'>
                            <div className='space-y-2'>
                                <p className='text-sm font-semibold'>name</p>
                                <Input value={name} minLength={2} maxLength={24} className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setName(e.currentTarget.value)} />
                            </div>

                            <div className='space-y-2'>
                                <p className='text-sm font-semibold'>url</p>
                                <Input value={url} minLength={12} maxLength={100} className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setURL(e.currentTarget.value)} />
                            </div>

                            <div className='space-y-2'>
                                <p className='text-sm font-semibold'>icon url</p>
                                <Input value={icon} maxLength={300} placeholder='https://...' className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setIcon(e.currentTarget.value)} />
                                <p className='text-xs text-muted-foreground'>this is only shown to you. if you want to try to IP log, you can enjoy your own IP ❤️</p>
                            </div>

                            <div className='space-y-1'>
                                <p className='text-sm font-semibold'>app ID</p>

                                <div className='flex items-center gap-1'>
                                    <p className='font-mono text-sm break-all'>{app.id}</p>

                                    <Button variant='ghost' size='icon-xs' title='copy client ID' className='text-muted-foreground' onClick={() => copy('client ID', app.id)}>
                                        {copied === 'client ID' ? <Check /> : <Copy />}
                                    </Button>
                                </div>
                            </div>

                            <div className='space-y-1'>
                                <p className='text-sm font-semibold'>authorized by</p>
                                <p className='text-sm'>{installs} {installs === 1 ? 'user' : 'users'}</p>
                            </div>
                        </div>
                    </div>

                    <div className='flex justify-end mt-10'>
                        <Button variant='destructive' onClick={() => shadd.confirm(
                            `delete "${app.name}"`,
                            'this action cannot be undone...are you sure you want to delete this app?',
                            () => api.v1.apps.delete.post({ id }).then((res) => {
                                if (res.data) (navigate('/apps'), shadd.close());
                                else shadd.setError(errorFrom(res));
                            })
                        )}>
                            delete app
                        </Button>
                    </div>
                </>}
            </div>

            <SaveBar dirty={dirty} saving={saving} revert={revert} save={save} />
        </Shell>
    );
}

export default App;
