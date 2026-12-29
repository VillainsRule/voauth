import { useState } from 'preact/hooks';

import { Button } from '@/components/ui/button.tsx';
import { Input } from '@/components/ui/input.tsx';

import Shell from '../../../Shell';
import useApp from './shared/useApp';

import { Check, ChevronDown, Copy } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

import type { TargetedEvent } from 'preact';

const Docs = () => {
    const { id, apps, app, loaded, copied, copy } = useApp();

    const [chosenURI, setChosenURI] = useState('');
    const [state, setState] = useState('');

    const redirectURI = chosenURI || app.redirectURIs[0] || 'YOUR_REDIRECT_URI';
    const signInLink = `${location.origin}/oauth/v1?client_id=${app.id}&redirect_uri=${encodeURIComponent(redirectURI)}${state && `&state=${encodeURIComponent(state)}`}`;

    return (
        <Shell fill appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'docs' }}>
            <div className='flex flex-col flex-1 min-h-0 w-full px-2 pb-4'>
                <h1 className='text-2xl font-bold tracking-tight mb-4'>docs</h1>

                {loaded && (
                    <div className='space-y-2 mb-4'>
                        <p className='text-sm font-semibold'>your sign-in link</p>

                        <div className='grid sm:grid-cols-2 gap-2'>
                            <DropdownMenu.Root>
                                <DropdownMenu.Trigger disabled={!app.redirectURIs.length} className='group flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-input/30 px-2.5 text-sm text-left outline-none focus-visible:border-ring cursor-pointer disabled:cursor-default disabled:text-muted-foreground'>
                                    <span className='truncate'>{app.redirectURIs.length ? redirectURI : 'add a redirect URI on the oauth2 page first'}</span>
                                    <ChevronDown className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180' />
                                </DropdownMenu.Trigger>

                                <DropdownMenu.Portal>
                                    <DropdownMenu.Content sideOffset={6} className='z-50 w-(--radix-dropdown-menu-trigger-width) max-h-64 overflow-auto rounded-xl bg-popover text-popover-foreground ring-1 ring-foreground/10 shadow-lg p-1'>
                                        {app.redirectURIs.map((uri) => (
                                            <DropdownMenu.Item key={uri} onSelect={() => setChosenURI(uri)} className='flex items-center justify-between gap-3 rounded-lg p-2 text-sm outline-none data-highlighted:bg-secondary cursor-pointer'>
                                                <span className='truncate'>{uri}</span>
                                                {uri === redirectURI && <Check className='size-4 shrink-0' />}
                                            </DropdownMenu.Item>
                                        ))}
                                    </DropdownMenu.Content>
                                </DropdownMenu.Portal>
                            </DropdownMenu.Root>

                            <Input value={state} placeholder='state (optional)' className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setState(e.currentTarget.value)} />
                        </div>

                        <div className='flex items-center gap-2 rounded-xl bg-card ring-1 ring-foreground/10 py-2 pl-4 pr-2'>
                            <code className='flex-1 min-w-0 text-xs font-mono break-all'>{signInLink}</code>

                            <Button size='icon' title='copy sign-in link' disabled={!app.redirectURIs.length} onClick={() => copy('sign-in link', signInLink)}>
                                {copied === 'sign-in link' ? <Check /> : <Copy />}
                            </Button>
                        </div>
                    </div>
                )}

                <iframe src='/docs/generated' title='voauth docs' className='flex-1 w-full min-h-0 rounded-xl bg-card ring-1 ring-foreground/10' />
            </div>
        </Shell>
    );
}

export default Docs;
