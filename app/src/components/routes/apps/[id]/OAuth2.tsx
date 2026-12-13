import { Button } from '@/components/ui/button.tsx';
import { Input } from '@/components/ui/input.tsx';

import { cn } from 'cn';

import Shell from '../../../Shell';
import SaveBar from './shared/SaveBar';
import useApp from './shared/useApp';

import { Check, Copy, Link, X } from 'lucide-react';

import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import type { TargetedEvent } from 'preact';

const OAuth2 = () => {
    const { id, apps, app, setApp, loaded, editedURIs, setEditedURIs, copied, copy, saving, dirty, revert, save } = useApp();

    return (
        <Shell appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'oauth2' }}>
            <div className='w-full px-2 pb-24'>
                <h1 className='text-2xl font-bold tracking-tight'>oauth2</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-8'>these keys connect users to your app</p>

                {loaded && (
                    <div className='space-y-10'>
                        <div className='space-y-4'>
                            <h2 className='text-lg font-semibold'>client information</h2>

                            <div className='grid md:grid-cols-2 gap-5 items-start'>
                                {[
                                    { label: 'client ID', value: app.id, shown: app.id },
                                    { label: 'client secret', value: app.secret, shown: app.secret.slice(0, 3) + '...', hidden: true }
                                ].map((field) => (
                                    <div key={field.label} className='space-y-2 min-w-0'>
                                        <p className='text-sm font-semibold'>{field.label}</p>

                                        <div className='relative'>
                                            <Input value={field.shown} readOnly className={cn('h-10 pr-11 text-muted-foreground pointer-events-none', field.hidden && 'select-none')} />

                                            <Button size='icon' title={`copy ${field.label}`} className='absolute top-1 right-1' onClick={() => copy(field.label, field.value)}>
                                                {copied === field.label ? <Check /> : <Copy />}
                                            </Button>
                                        </div>

                                        {field.label === 'client secret' && (
                                            <Button variant='secondary' onClick={() => shadd.confirm(
                                                'reset client secret',
                                                'the old secret stops working right away; update your app with the new one ASAP!',
                                                () => api.v1.apps.secret.post({ id }).then((res) => {
                                                    if (res.data) (setApp((prev) => ({ ...prev, secret: res.data.secret })), shadd.close());
                                                    else shadd.setError(errorFrom(res));
                                                })
                                            )}>
                                                reset secret
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className='space-y-3'>
                            <div>
                                <h2 className='text-lg font-semibold'>redirect URIs</h2>
                                <p className='text-sm text-muted-foreground'>you need at least one to authorize users. voauth only redirects users to uris below.</p>
                            </div>

                            {[...editedURIs, ''].map((uri, i) => {
                                const isNew = i === editedURIs.length;

                                return (
                                    <div key={i} className='flex items-center gap-2'>
                                        <Input
                                            value={uri}
                                            placeholder={isNew ? 'https://...' : undefined}
                                            className='h-9'
                                            onInput={(e: TargetedEvent<HTMLInputElement>) => setEditedURIs(isNew ? [...editedURIs, e.currentTarget.value] : editedURIs.map((u, j) => j === i ? e.currentTarget.value : u))}
                                            onBlur={() => {
                                                if (!isNew && !uri.trim()) setEditedURIs(editedURIs.filter((_, j) => j !== i));
                                            }}
                                        />

                                        <Button variant='ghost' size='icon' title='copy sign-in link' className={isNew ? 'invisible' : 'text-muted-foreground'} onClick={() => copy(`uri${i}`, `${location.origin}/oauth/v1?client_id=${app.id}&redirect_uri=${encodeURIComponent(uri)}`)}>
                                            {copied === `uri${i}` ? <Check /> : <Link />}
                                        </Button>

                                        <Button variant='ghost' size='icon' className={isNew ? 'invisible' : 'text-muted-foreground'} onClick={() => setEditedURIs(editedURIs.filter((_, j) => j !== i))}>
                                            <X />
                                        </Button>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </div>

            <SaveBar dirty={dirty} saving={saving} revert={revert} save={save} />
        </Shell>
    );
}

export default OAuth2;
