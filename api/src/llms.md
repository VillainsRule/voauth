# voauth

voauth is a small auth service at {{origin}}. Apps use it for two things:

1. **OAuth sign-in**: "sign in with voauth", which tells your app who the user is.
2. **API keys**: users mint keys for your app, and your app verifies them locally.

Your app does not need its own user database, password handling or API key storage.

API reference: {{origin}}/docs (OpenAPI JSON at {{origin}}/docs/generated/json).

## Concepts

- **User**: a voauth account. It has a numeric `id` (stable, starts at 0, so do not treat `0` as missing) and a `username` (2 to 16 characters: lowercase letters, numbers, underscores). Store the `id`, not the username.
- **App**: something registered on voauth by its owner. It has a client ID (also called app ID), a client secret, a list of redirect URIs and an access mode.
- **Access mode**: `anyone` lets every voauth account sign in. `list` lets in only the owner and the users the owner added.

Users sign in to voauth with a password or a passkey.

## Setting up an app

1. Sign in at {{origin}}/auth.
2. Create an app at {{origin}}/apps with a name and URL.
3. On the app's **oauth2** tab, copy the client ID and client secret, and add your redirect URIs (up to 20).
4. On the **users** tab, choose who can sign in.
5. If you want API keys, copy the signing key from the **user keys** tab.

Keep the client secret and signing keys on your server. Never ship them to a browser or commit them.

## OAuth sign-in

### 1. Send the user to voauth

```
{{origin}}/oauth/v1?client_id=CLIENT_ID&redirect_uri=REDIRECT_URI&state=STATE
```

- `client_id`: your app's ID.
- `redirect_uri`: URL-encoded. Its protocol, host, port and path must match a registered redirect URI. The query string is not compared.
- `state`: optional but recommended. Use a random value and check that it comes back unchanged to prevent CSRF.

voauth signs the user in if needed, and asks them to approve your app the first time.

### 2. Receive the code

The user is redirected to:

```
REDIRECT_URI?code=CODE&state=STATE
```

The code expires after 5 minutes and works once.

### 3. Exchange the code, from your server

```bash
curl -X POST {{origin}}/api/v1/oauth/validate \
  -H 'Content-Type: application/json' \
  -d '{ "appId": "CLIENT_ID", "appSecret": "CLIENT_SECRET", "code": "CODE", "redirectURI": "REDIRECT_URI" }'
```

`redirectURI` is optional. If you send it, it must be exactly the `redirect_uri` from step 1.

Success:

```json
{ "success": true, "user": { "id": 1, "username": "someone" }, "access": "anyone" }
```

Failure:

```json
{ "error": "invalid code" }
```

**Failures from this endpoint use HTTP 200.** Always check the body for `error`, not only the status code.

voauth does not mint access or refresh tokens. After this exchange, create your own session for the user.

## API keys

Users create keys at {{origin}}/keys for apps they have connected to or own. They pick a name and an expiry of 7, 30, 90 or 365 days. The key is shown once.

Your app receives the key however you like. The usual way is a header:

```
Authorization: Bearer vk_...
```

Keys are self-contained and signed, so **your app verifies them locally**, with no request to voauth.

### Verifying keys

Save this as `verify.ts` (Node or Bun, no dependencies):

```ts
{{verifier}}```

Use it:

```ts
import { createVerifier } from './verify';

const verify = createVerifier({ 1: process.env.VOAUTH_SIGNING_KEY! }, {
  url: '{{origin}}',
  id: process.env.VOAUTH_CLIENT_ID!,
  secret: process.env.VOAUTH_CLIENT_SECRET!
});

const key = verify(token);
if (!key) throw new Error('invalid, expired or deleted key');

key.userId;
```

`verify` returns `null` or `{ userId, serial, scopes }`. `scopes` is always `0` for now.

The second argument is optional and turns on revocation.

### Deleted keys

Users can delete a key. Since verification is local, your app only finds out if it pulls the list:

```bash
curl -X POST {{origin}}/api/keys/revoked \
  -H 'Content-Type: application/json' \
  -d '{ "id": "CLIENT_ID", "secret": "CLIENT_SECRET" }'
```

```json
{ "revoked": ["1.3", "7.1"] }
```

Each entry is `userId.serial`. The list is complete each time and only holds deleted keys that have not expired yet. Bad credentials return 401. More than 60 requests a minute from one IP returns 429.

Pull it at startup and then hourly, which the verifier above does. A deleted key can keep working for up to an hour. If a pull fails, the verifier keeps the last list it got, so after resetting your client secret, update your app.

### Signing keys and rotation

The first byte of every API key is the signing key version. Pass every version you still accept:

```ts
createVerifier({ 1: OLD_KEY, 2: NEW_KEY });
```

Rotate on the **user keys** tab. New API keys use the new version. Removing an old version from your config kills every API key signed with it.

### Key format

`vk_` followed by 24 bytes in base64url, 35 characters in total:

| bytes | field |
|---|---|
| 1 | signing key version |
| 4 | user ID |
| 2 | serial, unique per user |
| 2 | scopes |
| 3 | expiry, in minutes since 2026-01-01 UTC |
| 12 | HMAC-SHA256 of the first 12 bytes, truncated |

### What a valid key does not tell you

A valid key proves that voauth issued it to that user ID for your app and that it has not expired. The app's access list is checked when the key is made, not when it is used. If someone loses access to your app, voauth adds their keys to the deleted list, so they keep verifying until your next pull. Without revocation turned on, they verify until they expire. Restoring access does not restore deleted keys.

## Request rules

- Request bodies must be JSON with `Content-Type: application/json`, or voauth returns 415.
- The endpoints an app's server calls are `/api/v1/oauth/validate` and `/api/keys/revoked`. Other `/api` routes belong to the voauth website and are not a public API.
- `GET /api/status` returns `OK`.
