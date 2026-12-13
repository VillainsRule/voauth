import { useState } from 'preact/hooks';

import type { PublicApp } from '../../../../../types/index';

const AppIcon = ({ app, className }: { app: Pick<PublicApp, 'name' | 'icon'>, className: string }) => {
    const [broken, setBroken] = useState('');

    return app.icon && broken !== app.icon
        ? <img src={app.icon} alt='' referrerpolicy='no-referrer' className={`shrink-0 object-cover ${className}`} onError={() => setBroken(app.icon!)} />
        : <span className={`shrink-0 flex items-center justify-center bg-secondary font-bold uppercase select-none ${className}`}>{app.name.slice(0, 1)}</span>;
}

export default AppIcon;
