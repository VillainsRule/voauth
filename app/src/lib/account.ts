import { useEffect, useState } from 'preact/hooks';
import { navigate } from 'wouter-preact/use-browser-location';

import { startRegistration } from '@simplewebauthn/browser';

import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import type { PublicApp, PublicPasskey } from '../../../types/index';

export const cleanLink = (url: string) => url.replace(/^https?:\/\//, '').replace(/\/$/, '');

export const isURL = (value: string) => {
    try {
        new URL(value);
        return true;
    } catch {
        return false;
    }
}

export const getRelativeTime = (timestamp: number): string => {
    if (timestamp <= 0) return 'never';

    const diff = Math.floor((Date.now() - timestamp) / 1000);

    const units = [
        { name: 'month', secs: 2592000 },
        { name: 'week', secs: 604800 },
        { name: 'day', secs: 86400 },
        { name: 'hour', secs: 3600 },
        { name: 'minute', secs: 60 },
        { name: 'second', secs: 1 }
    ];

    for (const unit of units) {
        const value = Math.floor(diff / unit.secs);
        if (value > 0) return `${value} ${unit.name}${value > 1 ? 's' : ''} ago`;
    }

    return 'just now';
}

export const useHomeData = () => {
    const [apps, setApps] = useState<PublicApp[]>([]);
    const [passkeys, setPasskeys] = useState<PublicPasskey[]>([]);
    const [loaded, setLoaded] = useState(false);

    const refresh = () => api.v2.home.get().then((res) => {
        if (res.data) {
            setApps(res.data.apps);
            setPasskeys(res.data.passkeys.map((pk) => ({ ...pk, lastUsed: getRelativeTime(pk.lastUsed) })));
            setLoaded(true);
        } else shadd.alert('uh oh :(', errorFrom(res));
    });

    useEffect(() => {
        if (window.props.user) refresh();
    }, []);

    return { apps, passkeys, loaded, refresh };
}

export const createApp = () => shadd.prompt(
    'create an app',
    'you will be able to change this later',
    [
        { placeholder: 'app name', minLength: 2, maxLength: 24 },
        { placeholder: 'app url', minLength: 12, maxLength: 100, validate: isURL }
    ],
    (name: string, url: string) => api.v1.apps.post({ name, url }).then((res) => {
        if (res.data) (navigate('/apps/' + res.data.app.id), shadd.close());
        else shadd.setError(errorFrom(res));
    })
);

export const addPasskey = (onAdded: () => void) => shadd.prompt(
    'add a new passkey',
    'name it something you\'ll remember later, like your device\'s name.',
    { placeholder: 'iCloud', maxLength: 24, minLength: 1 },
    async (value: string) => {
        const options = await api.auth.webauthn.register.options.post({ name: value });
        if (!options.data) return shadd.setError(errorFrom(options));

        let attResp;
        try {
            attResp = await startRegistration({ optionsJSON: options.data });
        } catch (e) {
            console.error(e);
            return shadd.setError('an error occurred during passkey registration. please try again.');
        }

        const verifyRes = await api.auth.webauthn.register.verify.post(attResp);
        if (verifyRes.data) (onAdded(), shadd.close());
        else shadd.setError(errorFrom(verifyRes));
    }
);
