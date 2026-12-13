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

    const origin = location.origin;
    const redirectURI = chosenURI || app.redirectURIs[0] || 'YOUR_REDIRECT_URI';
    const signInLink = `${origin}/oauth/v1?client_id=${app.id}&redirect_uri=${encodeURIComponent(redirectURI)}${state && `&state=${encodeURIComponent(state)}`}`;

    const steps = [
        {
            title: '1. send the user to voauth',
            text: 'redirect them to the link below',
            builder: true
        },
        {
            title: '2. get the code',
            text: 'once voauth authorizes them, they end up on the redirect_uri',
            params: [
                { name: 'code', note: 'can be exchanged once; expires after 5 minutes' },
                { name: 'state', note: '(optional) the string from step 1' }
            ],
            code: `${redirectURI}${redirectURI.includes('?') ? '&' : '?'}code=abc123${state && `&state=${encodeURIComponent(state)}`}`
        },
        {
            title: '3. exchange it',
            text: 'this request should ALWAYS be sent from your server',
            params: [
                { name: 'appId', note: 'this app\'s id' },
                { name: 'appSecret', note: 'the special key (from the oauth2 page) that authenticates your server with voauth' },
                { name: 'code', note: 'the code from step 2' },
                { name: 'redirectURI', note: 'the redirect_uri from step 1' }
            ],
            code: `curl -X POST ${origin}/api/v1/oauth/validate \\
  -H 'Content-Type: application/json' \\
  -d '{ "appId": "${app.id}", "appSecret": "CLIENT_SECRET", "code": "abc123", "redirectURI": "${redirectURI}" }'`
        },
        {
            title: '4. you\'re done',
            text: 'note that errors at this endpoint are 200 with an error field in the body...ALWAYS parse the response',
            params: [
                { name: 'user', note: 'the id and username of whoever signed in.' },
                { name: 'access', note: 'the current access method; either "anyone" or "list"' },
                { name: 'error', note: 'present on failure with a string describing the error' }
            ],
            code: `{ "success": true, "user": { "id": 1, "username": "someone" }, "access": "anyone" }

{ "error": "invalid code" }`
        }
    ];

    return (
        <Shell appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'docs' }}>
            <div className='w-full px-2 pb-12'>
                <h1 className='text-2xl font-bold tracking-tight'>docs</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-8'>so, how does this voauth thing work?</p>

                <div className='space-y-8'>
                    {loaded && steps.map((step) => (
                        <div key={step.title} className='space-y-2'>
                            <p className='text-sm font-semibold'>{step.title}</p>
                            <p className='text-sm text-muted-foreground'>{step.text}</p>

                            {step.builder ? (
                                <div className='space-y-3 py-1'>
                                    <div className='grid sm:grid-cols-[7rem_1fr] gap-x-3 gap-y-1 sm:items-center'>
                                        <code className='text-xs font-mono font-semibold'>client_id</code>
                                        <Input value={app.id} readOnly className='h-9 font-mono text-muted-foreground' />
                                        <p className='sm:col-start-2 text-xs text-muted-foreground mb-2'>this app's id</p>

                                        <code className='text-xs font-mono font-semibold'>redirect_uri</code>
                                        <DropdownMenu.Root>
                                            <DropdownMenu.Trigger disabled={!app.redirectURIs.length} className='group flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-input/30 px-2.5 text-sm text-left outline-none focus-visible:border-ring cursor-pointer disabled:cursor-default disabled:text-muted-foreground'>
                                                <span className='truncate'>{app.redirectURIs.length ? redirectURI : 'add one on the oauth2 page first'}</span>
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
                                        <p className='sm:col-start-2 text-xs text-muted-foreground mb-2'>after auth, the user is redirected here with a code<br />this comes from the oauth2 page, where all URIs must be whitelisted</p>

                                        <code className='text-xs font-mono font-semibold'>state</code>
                                        <Input value={state} placeholder='anything you like' className='h-9' onInput={(e: TargetedEvent<HTMLInputElement>) => setState(e.currentTarget.value)} />
                                        <p className='sm:col-start-2 text-xs text-muted-foreground mb-2'>(optional) a random string to prevent CSRF or to maintain some form of state, which is passed to the redirect_uri</p>
                                    </div>

                                    <div className='flex items-center gap-2 rounded-xl bg-card ring-1 ring-foreground/10 py-2 pl-4 pr-2'>
                                        <code className='flex-1 min-w-0 text-xs font-mono break-all'>{signInLink}</code>

                                        <Button size='icon' title='copy sign-in link' disabled={!app.redirectURIs.length} onClick={() => copy('sign-in link', signInLink)}>
                                            {copied === 'sign-in link' ? <Check /> : <Copy />}
                                        </Button>
                                    </div>
                                </div>
                            ) : <>
                                <ul className='space-y-1.5 py-1'>
                                    {step.params!.map((param) => (
                                        <li key={param.name} className='flex flex-col sm:flex-row sm:items-baseline gap-1 sm:gap-3'>
                                            <code className='sm:w-28 shrink-0 text-xs font-mono font-semibold'>{param.name}</code>
                                            <span className='text-sm text-muted-foreground'>{param.note}</span>
                                        </li>
                                    ))}
                                </ul>

                                <pre className='rounded-xl bg-card ring-1 ring-foreground/10 p-4 text-xs font-mono overflow-x-auto whitespace-pre'>{step.code}</pre>
                            </>}
                        </div>
                    ))}
                </div>
            </div>
        </Shell>
    );
}

export default Docs;
