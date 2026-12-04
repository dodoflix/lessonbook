import { getMeta, setMeta } from '@/db/db';

import { getSecret, setSecret } from './secrets';
import { SyncError } from './types';
import { appPath, webRedirectUri } from './webPath';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = [DRIVE_SCOPE, 'openid', 'email']; // openid + email only to show which account is connected
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

interface Tokens {
  access: string;
  /** epoch ms */
  expiresAt: number;
}

/** Client ID built into this build (`VITE_GOOGLE_CLIENT_ID`, inlined by Vite). */
export const builtInClientId: string | undefined = import.meta.env.VITE_GOOGLE_CLIENT_ID || undefined;

/** The teacher's own Client ID (Settings) overrides the built-in one. */
export async function getClientId(): Promise<string | undefined> {
  return (await getMeta('google_client_id')) || builtInClientId;
}
export const setCustomClientId = (id: string) => setMeta('google_client_id', id.trim() || null);

/** Where Google sends the teacher back: our /oauth page under the base path. */
export const redirectUri = () => webRedirectUri(window.location.origin);

/** URL fragment at app start, captured before the router can touch the URL, so /oauth can read the token. */
export const initialUrlHash = window.location.hash;

const saveTokens = (t: Tokens) => setSecret('google_tokens', JSON.stringify(t));
const loadTokens = async (): Promise<Tokens | null> => JSON.parse((await getSecret('google_tokens')) ?? 'null');
const clearGoogle = () => setSecret('google_tokens', null);

/**
 * Start sign-in: full-page redirect (popups lose their opener under COOP), resolved later by
 * finishWebSignIn() on /oauth. Always resolves false here.
 */
export async function signIn(): Promise<boolean> {
  const clientId = await getClientId();
  if (!clientId) throw new SyncError('auth', 'no client id');
  const state = crypto.randomUUID();
  sessionStorage.setItem('google_oauth_state', state);
  sessionStorage.setItem('google_oauth_return', appPath(window.location.pathname)); // come back to where sign-in started (Settings, onboarding)
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPES.join(' '),
    state,
    include_granted_scopes: 'true',
  });
  window.location.assign(`${discovery.authorizationEndpoint}?${q}`);
  return false;
}

/** Best effort: the signed-in email, shown in Settings. */
async function rememberAccount(token: string) {
  try {
    const r = await fetch(discovery.userInfoEndpoint, { headers: { Authorization: `Bearer ${token}` } });
    await setMeta('google_account', r.ok ? ((await r.json()).email ?? null) : null);
  } catch {
    await setMeta('google_account', null);
  }
}

export const getAccount = () => getMeta('google_account');

/** Where the teacher started signing in. */
export function takeReturnPath(): string {
  const p = sessionStorage.getItem('google_oauth_return');
  sessionStorage.removeItem('google_oauth_return');
  return p && p !== '/oauth' ? p : '/';
}

/** Read the token Google put in the URL fragment. Returns false for a foreign or tampered redirect. */
export async function finishWebSignIn(hash: string): Promise<boolean> {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const state = sessionStorage.getItem('google_oauth_state');
  sessionStorage.removeItem('google_oauth_state');
  const access = p.get('access_token');
  if (!access || !state || p.get('state') !== state) return false;
  await saveTokens({ access, expiresAt: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 });
  await rememberAccount(access);
  return true;
}

/** A valid access token, or SyncError('auth') when the teacher must sign in again (the implicit flow has no refresh token). */
export async function getAccessToken(): Promise<string> {
  const t = await loadTokens();
  if (!t || t.expiresAt - Date.now() <= 60_000) throw new SyncError('auth');
  return t.access;
}

/** Forget tokens and tell Google to revoke them (best effort). */
export async function signOut() {
  const t = await loadTokens();
  await clearGoogle();
  await setMeta('google_account', null);
  const token = t?.access;
  if (token) await fetch(`${discovery.revocationEndpoint}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
}
