import { useEffect, useState } from 'preact/hooks';
import { useParams } from 'wouter-preact';
import { navigate } from 'wouter-preact/use-browser-location';

import { isURL, useHomeData } from '@/lib/account.ts';
import api, { errorFrom } from '@/lib/eden.ts';
import { shadd } from '@/lib/shadd.tsx';

import type { DBApp, PublicUser } from '../../../../../../../types/index';

const useApp = () => {
    const params = useParams();
    const id = params.id!;

    const { apps, refresh } = useHomeData();

    const [app, setApp] = useState<DBApp>({ id, name: '', url: '', redirectURIs: [], ownerId: 0, secret: '' });
    const [installs, setInstalls] = useState(0);
    const [users, setUsers] = useState<PublicUser[]>([]);
    const [loaded, setLoaded] = useState(false);

    const [name, setName] = useState('');
    const [url, setURL] = useState('');
    const [icon, setIcon] = useState('');
    const [editedURIs, setEditedURIs] = useState<string[]>([]);

    const [copied, setCopied] = useState('');
    const [saving, setSaving] = useState(false);

    const cleanedURIs = editedURIs.map((uri) => uri.trim()).filter(Boolean);

    const infoDirty = loaded && (name !== app.name || url !== app.url || icon !== (app.icon || ''));
    const urisDirty = loaded && (cleanedURIs.length !== app.redirectURIs.length || cleanedURIs.some((uri, i) => uri !== app.redirectURIs[i]));
    const dirty = infoDirty || urisDirty;

    const fetchApp = () => api.v1.apps.info.post({ id }).then((res) => {
        if (res.data) {
            setApp(res.data.app);
            setName(res.data.app.name);
            setURL(res.data.app.url);
            setIcon(res.data.app.icon || '');
            setEditedURIs(res.data.app.redirectURIs);
            setInstalls(res.data.installs);
            setUsers(res.data.users);
            setLoaded(true);
        } else shadd.alert('failed to fetch app :(', errorFrom(res), res.error?.status === 404 ? () => navigate('/apps', { replace: true }) : undefined);
    });

    useEffect(() => {
        if (window.props.user) fetchApp();
    }, []);

    useEffect(() => {
        const unloadListener = (e: BeforeUnloadEvent) => {
            if (dirty) e.preventDefault();
        };

        window.addEventListener('beforeunload', unloadListener);
        return () => window.removeEventListener('beforeunload', unloadListener);
    }, [dirty]);

    const copy = (key: string, value: string) => {
        setCopied(key);
        navigator.clipboard.writeText(value);
        setTimeout(() => setCopied(''), 2000);
    };

    const revert = () => {
        setName(app.name);
        setURL(app.url);
        setIcon(app.icon || '');
        setEditedURIs(app.redirectURIs);
    };

    const save = async () => {
        if (infoDirty && !isURL(url)) return shadd.alert('uh oh :(', 'that app url isn\'t valid');
        if (infoDirty && icon && !isURL(icon)) return shadd.alert('uh oh :(', 'that picture url isn\'t valid');

        setSaving(true);

        try {
            if (infoDirty) {
                const res = await api.v1.apps.patch({ id, name, url, icon });
                if (!res.data) return shadd.alert('failed to update app :(', errorFrom(res));
                setApp((prev) => ({ ...prev, name, url, icon }));
                refresh();
            }

            if (urisDirty) {
                const res = await api.v1.apps.redirectURIs.post({ id, uris: cleanedURIs });
                if (!res.data) return shadd.alert('failed to save redirect URIs :(', errorFrom(res));
                setApp((prev) => ({ ...prev, redirectURIs: cleanedURIs }));
                setEditedURIs(cleanedURIs);
            }
        } finally {
            setSaving(false);
        }
    };

    return { id, apps, app, setApp, installs, users, setUsers, loaded, name, setName, url, setURL, icon, setIcon, editedURIs, setEditedURIs, copied, copy, saving, dirty, revert, save };
}

export default useApp;
