import { useState } from 'preact/hooks';

import { Button } from '@/components/ui/button.tsx';
import { Input } from '@/components/ui/input.tsx';

import Shell from '../../../Shell';
import useApp from './shared/useApp';

import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import type { TargetedEvent } from 'preact';

const Users = () => {
    const { id, apps, app, setApp, users, setUsers, loaded } = useApp();

    const [draft, setDraft] = useState('');
    const [error, setError] = useState('');

    const access = app.access || 'anyone';

    return (
        <Shell appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'users' }}>
            <div className='w-full px-2 pb-12'>
                <h1 className='text-2xl font-bold tracking-tight'>users</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-5'>who gets to authorize this app?</p>

                {loaded && (
                    <div className='space-y-3'>
                        {([{ key: 'anyone', label: 'anyone', hint: 'all voauth accounts can authorize' }, { key: 'list', label: 'only people i add', hint: 'you (and anyone else you add below) are the only ones who can authorize' }] as const).map((option) => (
                            <div key={option.key} className={`rounded-xl bg-card ring-1 transition-colors ${access === option.key ? 'ring-ring' : 'ring-foreground/10'}`}>
                                <button className='flex w-full items-center gap-3 p-4 text-left cursor-pointer' onClick={() => api.v1.apps.access.post({ id, access: option.key }).then((res) => {
                                    if (res.data) setApp((prev) => ({ ...prev, access: option.key }));
                                    else shadd.alert('uh oh :(', errorFrom(res));
                                })}>
                                    <span className={`size-4 shrink-0 rounded-full border ${access === option.key ? 'border-4 border-primary' : 'border-input'}`} />

                                    <span>
                                        <span className='block text-sm font-semibold'>{option.label}</span>
                                        <span className='block text-xs text-muted-foreground'>{option.hint}</span>
                                    </span>
                                </button>

                                {option.key === 'list' && access === 'list' && (
                                    <div className='space-y-2 px-4 pb-4'>
                                        <form className='flex gap-2 max-w-xl' onSubmit={(e: TargetedEvent<HTMLFormElement>) => {
                                            e.preventDefault();
                                            if (!draft.trim()) return;

                                            api.v1.apps.users.add.post({ id, username: draft.trim() }).then((res) => {
                                                if (res.data) (setUsers((prev) => [...prev, res.data.user]), setDraft(''), setError(''));
                                                else setError(errorFrom(res));
                                            });
                                        }}>
                                            <Input value={draft} placeholder='full username' autocomplete='off' autocapitalize='off' spellcheck={false} className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => (setDraft(e.currentTarget.value), setError(''))} />
                                            <Button type='submit' size='lg'>add</Button>
                                        </form>

                                        {error && <p className='text-xs text-destructive'>{error}</p>}

                                        <div className='grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2'>
                                            {users.map((user) => (
                                                <div key={user.id} className='flex items-center justify-between gap-3 rounded-lg bg-secondary/40 py-1.5 pl-4 pr-2'>
                                                    <span className='truncate font-medium'>@{user.username}</span>

                                                    <Button variant='ghost' size='sm' className='text-muted-foreground hover:text-destructive hover:bg-destructive/10' onClick={() => api.v1.apps.users.remove.post({ id, userId: user.id }).then((res) => {
                                                        if (res.data) setUsers((prev) => prev.filter((u) => u.id !== user.id));
                                                        else shadd.alert('uh oh :(', errorFrom(res));
                                                    })}>
                                                        remove
                                                    </Button>
                                                </div>
                                            ))}
                                        </div>

                                        {!users.length && <p className='text-sm text-muted-foreground px-4 py-2'>nobody, yet!</p>}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </Shell>
    );
}

export default Users;
