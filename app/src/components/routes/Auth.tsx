import { useEffect, useRef, useState } from 'preact/hooks'

import { startAuthentication, type PublicKeyCredentialDescriptorJSON } from '@simplewebauthn/browser'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'

import { ArrowRight, LoaderCircle } from 'lucide-react';

import api, { errorFrom } from '@/lib/eden'

import type { TargetedEvent, TargetedKeyboardEvent } from 'preact'

const searchParams = new URLSearchParams(window.location.search);

const safeTo = (() => {
    const to = searchParams.get('to');
    if (!to || !to.startsWith('/')) return null;
    try {
        const url = new URL(to, location.origin);
        return url.origin === location.origin ? url.href : null;
    } catch {
        return null;
    }
})();

const oauthRequest = (() => {
    if (!safeTo) return undefined;

    const { pathname, searchParams } = new URL(safeTo);
    const clientId = searchParams.get('client_id');
    const redirectURI = searchParams.get('redirect_uri');
    if (pathname !== '/oauth/v1' || !clientId || !redirectURI) return undefined;

    return { clientId, redirectURI, state: searchParams.get('state') ?? undefined };
})();

const Or = () => (
    <div className='relative flex items-center gap-3'>
        <div className='flex-1 h-px bg-border' />
        <span className='text-xs text-muted-foreground'>or</span>
        <div className='flex-1 h-px bg-border' />
    </div>
)

export default function Auth() {
    const [flowStep, setFlowStep] = useState<'username' | 'create' | 'password'>('username');
    const [allowCredentials, setAllowCredentials] = useState<{ id: string, type: 'public-key' }[]>([]);

    const [error, setError] = useState<string>('');
    const [busy, setBusy] = useState(false);
    const [approval, setApproval] = useState('');

    const [usernameInput, setUsernameInput] = useState<string>('');
    const [passwordInput, setPasswordInput] = useState<string>('');
    const [passwordConfInput, setPasswordConfInput] = useState<string>('');

    const passkeyRef = useRef<HTMLButtonElement>(null);
    const passwordRef = useRef<HTMLInputElement>(null);
    const passwordConfRef = useRef<HTMLInputElement>(null);

    const passkeysEnabled = window.props.passkeys.enabled;
    const showPasskey = passkeysEnabled && (flowStep === 'username' || (flowStep === 'password' && allowCredentials.length > 0));

    const next = () => {
        if (safeTo) location.replace(safeTo);
        else location.replace('/home');
    }

    const doWebAuthn = async (allowedIds?: PublicKeyCredentialDescriptorJSON[], skipErrors?: boolean) => {
        setError('');

        try {
            const res = await api.auth.webauthn.login.options.post({ username: flowStep === 'password' ? usernameInput : '' });
            if (!res.data) {
                if (!skipErrors) setError(errorFrom(res));
                return;
            }

            if (allowedIds && allowedIds.length > 0) {
                res.data.allowCredentials = allowedIds.map(e => ({ ...e, type: 'public-key' }));
                res.data.userVerification = 'required';
            }

            const assertionResp = await startAuthentication({ optionsJSON: res.data });
            const verification = await api.auth.webauthn.login.verify.post(assertionResp);

            if (verification.data) next();
            else setError(errorFrom(verification));
        } catch (err) {
            console.log(err);
            if (!skipErrors) setError('failed to complete passkey authentication. try again or sign in with another method.');
        }
    }

    const submit = async (e: TargetedEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (busy) return;
        setError('');

        if (flowStep === 'create' && passwordInput !== passwordConfInput) return setError('passwords do not match');

        setBusy(true);

        try {
            if (flowStep === 'username') {
                const res = await api.auth.flow.username.post({ username: usernameInput });

                if (res.data) {
                    setAllowCredentials(res.data.allowCredentials);
                    setFlowStep('password');
                    if (res.data.allowCredentials.length > 0) doWebAuthn(res.data.allowCredentials, true);
                } else if (res.error?.status === 404) setFlowStep('create');
                else setError(errorFrom(res));
            } else {
                const res = flowStep === 'create' ?
                    await api.auth.flow.create.post({ username: usernameInput, password: passwordInput }) :
                    await api.auth.flow.password.post({ username: usernameInput, password: passwordInput, oauth: oauthRequest });

                if (res.data && 'user' in res.data) next();
                else if (res.data && 'approval' in res.data) (setApproval(res.data.approval), setPasswordInput(''));
                else setError(errorFrom(res));
            }
        } catch (err) {
            console.log(err);
            setError('something went wrong. try again.');
        } finally {
            setBusy(false);
        }
    }

    useEffect(() => {
        const { allowCredentials } = window.props.passkeys;

        if (window.props.user) {
            if (safeTo) location.replace(safeTo);
            else location.replace('/home');
        } else if (passkeysEnabled && allowCredentials.length > 0) doWebAuthn(allowCredentials, true);
    }, []);

    useEffect(() => {
        if (flowStep === 'password' && passkeyRef.current) passkeyRef.current.focus();
        else if (flowStep !== 'username') passwordRef.current?.focus();
    }, [flowStep]);

    useEffect(() => {
        if (!approval) return;

        let timeout: ReturnType<typeof setTimeout>;
        let cancelled = false;

        const poll = async () => {
            const res = await api.auth.approvals.status.post({ id: approval }).catch(() => null);
            if (cancelled) return;

            if (res?.data && 'redirect' in res.data) location.replace(res.data.redirect);
            else if (res?.error) (setApproval(''), setError(errorFrom(res)));
            else timeout = setTimeout(poll, 2000);
        }

        poll();
        return () => (cancelled = true, clearTimeout(timeout));
    }, [approval]);

    if (window.props.user) return null;

    return (
        <div className='min-h-screen flex items-center justify-center bg-muted/30'>
            <Card className='w-11/12 md:w-full max-w-sm md:gap-3!'>
                <CardHeader className='text-center flex flex-col items-center gap-0'>
                    <CardTitle className='text-xl'>voauth</CardTitle>
                    <CardDescription>
                        {approval ? 'check another device to confirm the login' : flowStep === 'username' ?(safeTo ? 'login with voauth to continue' : passkeysEnabled ? 'enter your username or tap your passkey' : 'enter your username to continue') :
                            flowStep === 'create' ? 'you don\'t have an account. register one:' :
                                allowCredentials.length > 0 && passkeysEnabled ? `use your passkey${oauthRequest ? ', password, or login code' : ' or enter your password'}` : oauthRequest ? 'enter your password or login code' : 'enter your password to continue'}
                    </CardDescription>
                </CardHeader>

                <CardContent>
                    {approval ? <LoaderCircle className='size-6 mx-auto my-4 animate-spin text-muted-foreground' /> : <form className='space-y-3' onSubmit={submit}>
                        {flowStep === 'username' ? (
                            <div className='flex gap-3'>
                                <Input
                                    placeholder='username'
                                    type='text'
                                    value={usernameInput}
                                    minLength={2}
                                    maxLength={16}
                                    required
                                    autoFocus
                                    name='username'
                                    autocomplete='username'
                                    onInput={(e: TargetedEvent<HTMLInputElement>) => setUsernameInput(e.currentTarget.value)}
                                />

                                <Button type='submit' size='icon' variant='outline' disabled={busy}><ArrowRight /></Button>
                            </div>
                        ) : (
                            <input type='text' name='username' autocomplete='username' value={usernameInput} readOnly hidden />
                        )}

                        {flowStep === 'username' && showPasskey && <Or />}

                        {showPasskey && (
                            <button
                                type='button'
                                ref={passkeyRef}
                                onClick={() => doWebAuthn(flowStep === 'password' ? allowCredentials : [])}
                                className='w-full border-2 border-dashed border-border hover:bg-muted/50 outline-none focus:border-muted-foreground py-4 rounded-lg flex items-center justify-center transition-colors duration-150 cursor-pointer'
                            >
                                <span className='text-sm text-muted-foreground'>tap to use a passkey</span>
                            </button>
                        )}

                        {flowStep === 'password' && showPasskey && <Or />}

                        {flowStep !== 'username' && <>
                            <Input
                                key={flowStep}
                                placeholder={flowStep === 'password' && oauthRequest ? 'password or login code' : 'password'}
                                type='password'
                                ref={passwordRef}
                                value={passwordInput}
                                minLength={6}
                                maxLength={48}
                                required
                                name='password'
                                autocomplete={flowStep === 'create' ? 'new-password' : 'current-password'}
                                onInput={(e: TargetedEvent<HTMLInputElement>) => setPasswordInput(e.currentTarget.value)}
                                onKeyDown={(e: TargetedKeyboardEvent<HTMLInputElement>) => {
                                    if (flowStep !== 'create' || e.key !== 'Enter') return;
                                    e.preventDefault();
                                    passwordConfRef.current?.focus();
                                }}
                            />

                            {flowStep === 'create' && (
                                <Input
                                    placeholder='confirm password'
                                    type='password'
                                    ref={passwordConfRef}
                                    value={passwordConfInput}
                                    minLength={6}
                                    maxLength={48}
                                    required
                                    name='confirm-password'
                                    autocomplete='new-password'
                                    onInput={(e: TargetedEvent<HTMLInputElement>) => setPasswordConfInput(e.currentTarget.value)}
                                />
                            )}

                            <Button type='submit' className='w-full' variant='outline' disabled={busy}>
                                {flowStep === 'create' ? 'create account' : 'login'}
                            </Button>
                        </>}

                        {error && (<p className='text-destructive text-sm'>{error}</p>)}
                    </form>}
                </CardContent>
            </Card>
        </div>
    )
}