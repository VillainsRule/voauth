import { useEffect, useState } from 'preact/hooks';
import { Link, useLocation } from 'wouter-preact';
import { navigate } from 'wouter-preact/use-browser-location';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';

import { ArrowLeft, BookOpen, Check, ChevronDown, Copy, Hash, House, KeyRound, LayoutGrid, LogOut, Settings, Shield, UserRound, Users, X } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';

import AppIcon from './routes/apps/AppIcon';
import LoginCode from './routes/LoginCode';

import api from '@/lib/eden';

import { Fragment, type ComponentChildren } from 'preact';
import type { PublicApp } from '../../../types/index';

interface ShellProps {
    appNav?: { id: string, name: string, icon: string, apps: PublicApp[], active: 'general' | 'oauth2' | 'users' | 'keys' | 'docs' };
    isPublic?: boolean;
    fill?: boolean;
    children: ComponentChildren;
}

const Shell = ({ appNav, isPublic, fill, children }: ShellProps) => {
    const [location] = useLocation();
    const [copied, setCopied] = useState(false);
    const [codeOpen, setCodeOpen] = useState(false);
    const [approvals, setApprovals] = useState<{ id: string, ip: string, app?: string, redirectHost: string }[]>([]);

    const approval = approvals[0];

    const decide = (id: string, approve: boolean) => api.auth.approvals.post({ id, approve }).then(() => setApprovals((prev) => prev.filter(a => a.id !== id)));

    useEffect(() => {
        if (!window.props.user && !isPublic) navigate('/auth');
    }, []);

    useEffect(() => {
        if (!window.props.user) return;

        const poll = () => document.visibilityState === 'visible' && api.auth.approvals.get().then((res) => res.data && setApprovals(res.data.approvals));

        poll();
        const interval = setInterval(poll, 3000);
        return () => clearInterval(interval);
    }, []);

    if (!window.props.user && !isPublic) return <>redirecting...</>;

    const items = appNav ? [
        { href: `/apps/${appNav.id}`, label: 'general', icon: Settings, active: appNav.active === 'general' },
        { href: `/apps/${appNav.id}/oauth2`, label: 'oauth2', icon: Shield, active: appNav.active === 'oauth2' },
        { href: `/apps/${appNav.id}/keys`, label: 'api keys', icon: KeyRound, active: appNav.active === 'keys' },
        { href: `/apps/${appNav.id}/users`, label: 'users', icon: Users, active: appNav.active === 'users' },
        { href: `/apps/${appNav.id}/docs`, label: 'docs', icon: BookOpen, active: appNav.active === 'docs' }
    ] : [
        { href: '/home', label: 'home', icon: House, active: location === '/home' },
        { href: '/apps', label: 'applications', icon: LayoutGrid, active: location === '/apps' },
        { href: '/keys', label: 'api keys', icon: KeyRound, active: location === '/keys' },
        { href: '/account', label: 'account', icon: UserRound, active: location === '/account' }
    ];

    return (
        <div className={`flex flex-col bg-muted/30 ${fill ? 'h-dvh' : 'min-h-screen md:h-screen'}`}>
            <Dialog open={!!approval}>
                <DialogContent className='sm:max-w-sm' showCloseButton={false} onEscapeKeyDown={(e: Event) => e.preventDefault()} onInteractOutside={(e: Event) => e.preventDefault()}>
                    <DialogHeader>
                        <DialogTitle>confirm login</DialogTitle>
                        <DialogDescription>someone used your login code to sign into {approval?.app || 'an app'}. only approve if this was you.</DialogDescription>
                    </DialogHeader>

                    <div className='flex flex-col gap-1 text-xs text-muted-foreground break-all'>
                        <span>sends you to {approval?.redirectHost}</span>
                        <span>from IP {approval?.ip}</span>
                    </div>

                    <div className='grid grid-cols-2 gap-3'>
                        <Button variant='outline' className='h-12 hover:bg-destructive/10 hover:text-destructive' aria-label='deny login' onClick={() => decide(approval!.id, false)}><X className='size-5' /></Button>
                        <Button variant='outline' className='h-12' aria-label='approve login' onClick={() => decide(approval!.id, true)}><Check className='size-5' /></Button>
                    </div>
                </DialogContent>
            </Dialog>

            <header className='flex items-center shrink-0 py-4'>
                <Link href={window.props.user ? '/home' : '/'} className='md:w-72 shrink-0 text-center text-3xl font-extrabold tracking-tight text-primary drop-shadow-sm px-4 md:px-0'>voauth</Link>

                <div className='flex flex-1 justify-center px-4 md:pl-0 md:pr-8 min-w-0'>
                    <div className='flex items-center justify-between gap-3 w-full max-w-2xl rounded-xl bg-card ring-1 ring-foreground/10 py-1 pl-4 pr-1.5'>
                        {window.props.user ? <>
                            <div className='flex items-center gap-2 text-sm text-muted-foreground min-w-0'>
                                <span className='truncate text-base font-bold text-foreground'>@{window.props.user.username}</span>
                                <Badge
                                    variant='secondary'
                                    className='rounded-sm cursor-pointer'
                                    onClick={() => (setCopied(true), navigator.clipboard.writeText(window.props.user.id.toString()), setTimeout(() => setCopied(false), 2000))}
                                >
                                    ID: {window.props.user.id} {copied ? <Check className='ml-px' /> : <Copy className='ml-px' />}
                                </Badge>
                            </div>

                            <Dialog open={codeOpen} onOpenChange={setCodeOpen}>
                                <DialogTrigger className='flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs text-muted-foreground outline-none cursor-pointer hover:bg-secondary hover:text-foreground'>
                                    <Hash className='size-3.5' />
                                    login code
                                </DialogTrigger>
                                <DialogContent className='sm:max-w-md'>
                                    <DialogHeader>
                                        <DialogTitle>login code</DialogTitle>
                                        <DialogDescription>use this code to sign into third party apps. it doesn't sign you into voauth, and you'll need to approve the login.</DialogDescription>
                                    </DialogHeader>
                                    <LoginCode />
                                </DialogContent>
                            </Dialog>
                            <Button variant='ghost' size='sm' className='h-7 gap-1.5 text-xs text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
                                onClick={() => api.auth.logout.post().then(() => window.location.href = '/auth')}>
                                <LogOut className='size-3.5' />
                                logout
                            </Button>
                        </> : <>
                            <span className='text-sm text-muted-foreground py-1'>not logged in</span>
                            <Link href='/auth' className='rounded-lg px-2.5 py-1 text-xs text-muted-foreground hover:bg-secondary hover:text-foreground'>log in</Link>
                        </>}
                    </div>
                </div>
            </header>

            <div className='flex flex-col md:flex-row flex-1 min-h-0'>
                {window.props.user && (
                    <aside className='p-4 pb-0 md:p-6 md:pt-2 md:w-72 shrink-0 md:overflow-auto'>
                        {appNav && (
                            <div className='mb-3 space-y-3'>
                                <Link href='/apps' className='flex w-fit items-center gap-2 px-1 text-sm text-muted-foreground hover:text-foreground transition-colors'>
                                    <ArrowLeft className='size-4' />
                                    applications
                                </Link>

                                <DropdownMenu.Root>
                                    <DropdownMenu.Trigger className='group flex w-full items-center gap-3 rounded-xl bg-card ring-1 ring-foreground/10 p-2.5 text-left hover:bg-secondary transition-colors outline-none focus-visible:ring-ring cursor-pointer'>
                                        <AppIcon app={appNav} className='size-7 rounded-md text-xs' />
                                        <span className='flex-1 truncate text-sm font-semibold'>{appNav.name || '...'}</span>
                                        <ChevronDown className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180' />
                                    </DropdownMenu.Trigger>

                                    <DropdownMenu.Portal>
                                        <DropdownMenu.Content sideOffset={6} className='z-50 w-(--radix-dropdown-menu-trigger-width) max-h-80 overflow-auto rounded-xl bg-popover text-popover-foreground ring-1 ring-foreground/10 shadow-lg p-1'>
                                            {appNav.apps.map((app) => (
                                                <DropdownMenu.Item key={app.id} onSelect={() => navigate('/apps/' + app.id)} className='flex items-center gap-3 rounded-lg p-2 outline-none data-highlighted:bg-secondary cursor-pointer'>
                                                    <AppIcon app={app} className='size-6 rounded-md text-xs' />
                                                    <span className='flex-1 truncate text-sm'>{app.name}</span>
                                                    {app.id === appNav.id && <Check className='size-4 shrink-0' />}
                                                </DropdownMenu.Item>
                                            ))}
                                        </DropdownMenu.Content>
                                    </DropdownMenu.Portal>
                                </DropdownMenu.Root>
                            </div>
                        )}

                        <nav className='flex md:flex-col gap-1 overflow-x-auto'>
                            {items.map((item) => (
                                <Fragment key={item.href}>
                                    {appNav && item.href.endsWith('/docs') && <div className='shrink-0 self-stretch w-px md:w-auto md:h-px mx-1 md:mx-4 md:my-2 bg-border' />}

                                    <Link
                                        href={item.href}
                                        className={`flex items-center gap-3 rounded-lg px-4 md:px-7 py-2 ${appNav ? 'text-sm' : 'text-lg'} whitespace-nowrap transition-colors ${item.active ? 'font-semibold tracking-tight bg-secondary/60' : 'text-muted-foreground hover:text-foreground hover:bg-secondary/30'}`}
                                    >
                                        <item.icon className={appNav ? 'size-4 shrink-0' : 'size-5 shrink-0'} />
                                        {item.label}
                                    </Link>
                                </Fragment>
                            ))}
                        </nav>
                    </aside>
                )}

                <div className={`flex flex-col flex-1 min-w-0 min-h-0 px-4 md:pr-8 ${window.props.user ? 'md:pl-0' : 'md:pl-8'}`}>
                    <main className={`flex flex-1 min-h-0 py-2 ${fill ? 'overflow-hidden' : 'overflow-auto'}`}>
                        <div className={`flex flex-col w-full px-px ${fill ? 'h-full min-h-0' : 'min-h-full h-fit'}`}>{children}</div>
                    </main>
                </div>
            </div>
        </div>
    );
}

export default Shell;
