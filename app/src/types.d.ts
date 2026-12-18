import type { PublicKeyCredentialDescriptorJSON } from '@simplewebauthn/browser';

declare global {
    interface Window {
        props: {
            passkeys: {
                enabled: boolean;
                allowCredentials: PublicKeyCredentialDescriptorJSON[];
            }

            user: {
                id: number;
                username: string;
            }

            oauth: {
                error?: string;

                app?: {
                    id: string;
                    name: string;
                    url: string;
                    owner: string;
                };

                loginLink: string;
                redirectHost: string;

                ticket?: string;
                username?: string;
            }
        };
    }
}

export { }