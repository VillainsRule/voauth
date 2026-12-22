import { useEffect, useState } from 'preact/hooks';

import { Button } from '@/components/ui/button.tsx';
import { Input } from '@/components/ui/input.tsx';

import Shell from '../../../Shell';
import useApp from './shared/useApp';

import { Check, Copy } from 'lucide-react';

import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import verifier from '../../../../../../sdk/verify.ts?raw';

const UserKeys = () => {
    const { id, apps, app, loaded, copied, copy } = useApp();

    const usage = `import { createVerifier } from './verify';

const verify = createVerifier({ 1: process.env.VOAUTH_SIGNING_KEY! }, {
  url: '${location.origin}',
  id: '${id}',
  secret: process.env.VOAUTH_CLIENT_SECRET!
});

const key = verify(token);
if (!key) throw new Error('invalid, expired or deleted key');

key.userId;`;

    const [signingKeys, setSigningKeys] = useState<{ version: number, key: string }[]>([]);

    useEffect(() => {
        if (window.props.user) api.v1.apps.keys.post({ id }).then((res) => {
            if (res.data) setSigningKeys(res.data.keys);
            else shadd.alert('failed to fetch signing keys :(', errorFrom(res));
        });
    }, []);

    return (
        <Shell appNav={{ id, name: app.name, icon: app.icon || '', apps, active: 'keys' }}>
            <div className='w-full px-2 pb-12'>
                <h1 className='text-2xl font-bold tracking-tight'>api keys</h1>
                <p className='text-sm text-muted-foreground mt-1 mb-8'>users can create API keys for your app, which your app can check entirely offline!</p>

                {loaded && (
                    <div className='space-y-10'>
                        <div className='space-y-4'>
                            <h2 className='text-lg font-semibold'>signing keys</h2>

                            <div className='grid md:grid-cols-2 gap-5 items-start'>
                                {signingKeys.map((signingKey) => (
                                    <div key={signingKey.version} className='space-y-2 min-w-0'>
                                        <p className='text-sm font-semibold'>version {signingKey.version}</p>

                                        <div className='relative'>
                                            <Input value={signingKey.key.slice(0, 3) + '...'} readOnly className='h-10 pr-11 text-muted-foreground pointer-events-none select-none' />

                                            <Button size='icon' title={`copy version ${signingKey.version}`} className='absolute top-1 right-1' onClick={() => copy(`version ${signingKey.version}`, signingKey.key)}>
                                                {copied === `version ${signingKey.version}` ? <Check /> : <Copy />}
                                            </Button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <Button variant='secondary' onClick={() => shadd.confirm(
                                'rotate signing key',
                                'new keys will be signed with a new version. old keys keep working until you remove their version from your app\'s config, which kills every key made with it.',
                                () => api.v1.apps.keys.rotate.post({ id }).then((res) => {
                                    if (res.data) (setSigningKeys(res.data.keys), shadd.close());
                                    else shadd.setError(errorFrom(res));
                                })
                            )}>
                                rotate signing key
                            </Button>
                        </div>

                        <div className='space-y-3'>
                            <div className='flex items-center justify-between gap-3'>
                                <h2 className='text-lg font-semibold'>verify keys in your app</h2>

                                <Button variant='ghost' size='sm' className='text-muted-foreground' onClick={() => copy('verifier', verifier)}>
                                    {copied === 'verifier' ? <Check /> : <Copy />}
                                    copy verify.ts
                                </Button>
                            </div>

                            <pre className='rounded-xl bg-card ring-1 ring-foreground/10 p-4 text-xs overflow-auto'>{verifier}</pre>

                            <div className='flex items-center justify-between gap-3 pt-3'>
                                <h2 className='text-lg font-semibold'>usage</h2>

                                <Button variant='ghost' size='sm' className='text-muted-foreground' onClick={() => copy('usage', usage)}>
                                    {copied === 'usage' ? <Check /> : <Copy />}
                                    copy
                                </Button>
                            </div>

                            <pre className='rounded-xl bg-card ring-1 ring-foreground/10 p-4 text-xs overflow-auto'>{usage}</pre>

                            <p className='text-xs text-muted-foreground'>the second argument is technically optional. with it, your app checks hourly for keys that users have deleted. without it, users won't be able to revoke api keys.</p>
                        </div>
                    </div>
                )}
            </div>
        </Shell>
    );
}

export default UserKeys;
