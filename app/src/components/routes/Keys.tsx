import { useEffect, useState } from 'preact/hooks';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

import { Trash2 } from 'lucide-react';

import Shell from '../Shell';

import { getRelativeTime } from '@/lib/account';
import api, { errorFrom } from '@/lib/eden';
import { shadd } from '@/lib/shadd';

import type { TargetedEvent } from 'preact';

type KeyRow = { id: string, name: string, appId: string, appName: string, last4: string, createdAt: number, expiresAt: number, revokedAt?: number | undefined };
type KeyApp = { id: string, name: string, url: string, icon?: string | undefined };

const expiryOptions = [{ days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 90, label: '90 days' }, { days: 365, label: '1 year' }];

const expiresIn = (expiresAt: number): string => {
    const days = Math.ceil((expiresAt - Date.now()) / 86400000);
    return days <= 1 ? 'today' : `in ${days} days`;
}

const Keys = () => {
    const [keys, setKeys] = useState<KeyRow[]>([]);
    const [apps, setApps] = useState<KeyApp[]>([]);
    const [loaded, setLoaded] = useState(false);

    const [name, setName] = useState('');
    const [appId, setAppId] = useState('');
    const [days, setDays] = useState(30);
    const [creating, setCreating] = useState(false);

    const refresh = () => api.v1.keys.list.post().then((res) => {
        if (res.data) {
            setKeys(res.data.keys);
            setApps(res.data.apps);
            setLoaded(true);
        } else shadd.alert('uh oh :(', errorFrom(res));
    });

    useEffect(() => {
        if (window.props.user) refresh();
    }, []);

    return (
        <Shell>
            <div className='w-full px-2 pb-12'>
                <h1 className='text-3xl font-bold tracking-tight'>api keys</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-8'>keys let your own scripts and tools talk to apps that use voauth, as you</p>

                {loaded && (
                    <div className='space-y-10'>
                        <div className='space-y-3'>
                            <h2 className='text-lg font-semibold'>create a key</h2>

                            {apps.length ? (
                                <form className='flex flex-col md:flex-row md:items-end gap-3 max-w-3xl' onSubmit={(e: TargetedEvent<HTMLFormElement>) => {
                                    e.preventDefault();
                                    setCreating(true);

                                    api.v1.keys.create.post({ appId: appId || apps[0]!.id, name, days }).then((res) => {
                                        if (res.data) {
                                            setName('');
                                            refresh();
                                            shadd.copy('your new key', 'copy it now: it can\'t be shown again. it stops working on its own when it expires.', res.data.key);
                                        } else shadd.alert('uh oh :(', errorFrom(res));
                                    }).finally(() => setCreating(false));
                                }}>
                                    <div className='flex flex-1 flex-col gap-2 min-w-0'>
                                        <p className='text-sm font-semibold'>name</p>
                                        <Input value={name} required minLength={1} maxLength={32} placeholder='my laptop' autocomplete='off' className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setName(e.currentTarget.value)} />
                                    </div>

                                    <div className='flex flex-1 flex-col gap-2 min-w-0'>
                                        <p className='text-sm font-semibold'>app</p>

                                        <Select value={appId || apps[0]!.id} onValueChange={setAppId}>
                                            <SelectTrigger className='w-full data-[size=default]:h-9'>
                                                <SelectValue />
                                            </SelectTrigger>

                                            <SelectContent>
                                                {apps.map((app) => <SelectItem key={app.id} value={app.id}>{app.name}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className='flex flex-col gap-2'>
                                        <p className='text-sm font-semibold'>expires in</p>

                                        <Select value={String(days)} onValueChange={(value: string) => setDays(Number(value))}>
                                            <SelectTrigger className='w-full data-[size=default]:h-9'>
                                                <SelectValue />
                                            </SelectTrigger>

                                            <SelectContent>
                                                {expiryOptions.map((option) => <SelectItem key={option.days} value={String(option.days)}>{option.label}</SelectItem>)}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <Button type='submit' size='lg' disabled={creating}>create</Button>
                                </form>
                            ) : (
                                <p className='text-sm text-muted-foreground'>you haven't connected to any apps yet. sign in to an app with voauth first, then come back.</p>
                            )}

                            <p className='text-xs text-muted-foreground'>not all apps support deletion, so pick a short expiry and keep your key safe.</p>
                        </div>

                        <div className='space-y-3'>
                            <h2 className='text-lg font-semibold'>your keys</h2>

                            <div className='flex flex-col gap-2 w-full'>
                                {keys.length < 1
                                    ? <p className='text-center text-muted-foreground text-sm py-4'>you have no API keys.</p>
                                    : keys.map((key) => (
                                        <div key={key.id} className={`flex items-center justify-between w-full py-3 px-4 border rounded-md gap-4 ${key.revokedAt !== undefined ? 'opacity-60' : ''}`}>
                                            <div className='w-40 shrink-0 min-w-0'>
                                                <p className='font-medium truncate'>{key.name}</p>
                                                <p className='text-xs text-muted-foreground truncate'>{key.appName}</p>
                                            </div>

                                            <span className='font-mono text-sm text-muted-foreground bg-muted px-2 py-0.5 rounded hidden lg:block'>vk_{key.last4.padStart(32, '*')}</span>

                                            <div className='flex flex-col items-end gap-0 text-xs text-muted-foreground shrink-0 ml-auto'>
                                                <span>created {getRelativeTime(key.createdAt)}</span>

                                                {key.revokedAt !== undefined
                                                    ? <span className='text-destructive'>deleted {getRelativeTime(key.revokedAt)}</span>
                                                    : key.expiresAt < Date.now()
                                                        ? <span className='text-destructive'>expired</span>
                                                        : <span>expires {expiresIn(key.expiresAt)}</span>
                                                }
                                            </div>

                                            <div className='size-8 shrink-0'>
                                                {key.revokedAt === undefined && key.expiresAt >= Date.now() && (
                                                    <Button size='icon' variant='ghost' title='delete key' className='text-destructive hover:text-destructive hover:bg-destructive/10' onClick={() => shadd.confirm(
                                                        `delete "${key.name}"`,
                                                        'this key will stop working, but it can take up to an hour for apps to find out, and not all apps support revoking keys. this can\'t be undone.',
                                                        () => api.v1.keys.revoke.post({ id: key.id }).then((res) => {
                                                            if (res.data) (refresh(), shadd.close());
                                                            else shadd.setError(errorFrom(res));
                                                        })
                                                    )}>
                                                        <Trash2 />
                                                    </Button>
                                                )}
                                            </div>
                                        </div>
                                    ))
                                }
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </Shell>
    );
}

export default Keys;
