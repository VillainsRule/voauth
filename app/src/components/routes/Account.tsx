import { useState } from 'preact/hooks';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

import { KeyRound, X } from 'lucide-react';

import Shell from '../Shell';

import { addPasskey, useHomeData } from '@/lib/account';
import api, { errorFrom } from '@/lib/eden';
import { shadd } from '@/lib/shadd';

import type { TargetedEvent } from 'preact';

const Account = () => {
    const { passkeys, loaded, refresh } = useHomeData();

    const [password, setPassword] = useState('');
    const [message, setMessage] = useState('');

    return (
        <Shell>
            <div className='w-full px-2'>
                <h1 className='text-3xl font-bold tracking-tight mb-8'>account</h1>

                <div className='grid md:grid-cols-[10rem_1fr] gap-x-8 gap-y-3'>
                    <p className='text-lg font-semibold md:pt-1'>password</p>

                    <div>
                        <form className='flex gap-2 max-w-md' onSubmit={(e: TargetedEvent<HTMLFormElement>) => {
                            e.preventDefault();

                            api.auth.password.post({ password }).then((res) => {
                                if (res.data) (setPassword(''), setMessage('changed! you\'re logged out everywhere else.'));
                                else setMessage(errorFrom(res));
                            });
                        }}>
                            <Input type='password' autocomplete='new-password' placeholder='new password' minLength={6} maxLength={48} required value={password} onInput={(e: TargetedEvent<HTMLInputElement>) => setPassword(e.currentTarget.value)} />
                            <Button type='submit'>save</Button>
                        </form>

                        {message && <p className='text-xs text-muted-foreground mt-2'>{message}</p>}
                    </div>

                    <p className='text-lg font-semibold mt-8'>passkeys</p>

                    <div className='md:mt-8'>
                        <div className='grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3'>
                            {passkeys.map((pk) => (
                                <div key={pk.id} className='group relative flex flex-col items-center gap-1 rounded-xl bg-card ring-1 ring-foreground/10 p-4 min-w-0'>
                                    <button title='delete passkey' className='absolute top-2 right-2 text-muted-foreground md:opacity-0 group-hover:opacity-100 focus-visible:opacity-100 hover:text-destructive cursor-pointer'
                                        onClick={() => shadd.confirm(`delete "${pk.name}"`, 'you won\'t be able to sign in with it anymore.', () => api.auth.passkeys.delete.post({ id: pk.id }).then((res) => {
                                            if (res.data) (refresh(), shadd.close());
                                            else shadd.setError(errorFrom(res));
                                        }))}>
                                        <X className='size-4' />
                                    </button>

                                    <KeyRound className='size-10 my-2' />
                                    <p className='w-full truncate text-center font-medium'>{pk.name}</p>
                                    <p className='text-xs text-muted-foreground'>used {pk.lastUsed}</p>
                                </div>
                            ))}

                            {loaded && (
                                <button className='flex flex-col items-center justify-center gap-1 min-h-36 rounded-xl border-2 border-dashed text-muted-foreground hover:bg-muted/50 hover:text-foreground transition-colors cursor-pointer' onClick={() => addPasskey(refresh)}>
                                    <span className='text-4xl font-light'>+</span>
                                    add passkey
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </Shell>
    );
}

export default Account;
