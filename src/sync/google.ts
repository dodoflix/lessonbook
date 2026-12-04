import * as AuthSession from 'expo-auth-session';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { getMeta, setMeta } from '@/db/db';

import { getSecret, setSecret } from './secrets';
import { SyncError } from './types';
import { appPath, webRedirectUri } from './webPath';

WebBrowser.maybeCompleteAuthSession();

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = [DRIVE_SCOPE, 'openid', 'email']; // openid + email only to show which account is connected
const BUNDLE_ID = 'org.lessonbook.app'; // keep equal to app.json: it is the registered redirect scheme on iOS/Android
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  tokenEndpoint: 'https://oauth2.googleapis.com/token',
  userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

interface Tokens {
  access: string;
  refresh?: string;
  /** epoch ms */
  expiresAt: number;
}

/** The desktop (Electron) shell's bridge (desktop/preload.js): Google blocks OAuth in embedded browsers, so the shell signs in through the system browser. */
interface DesktopBridge {
  clientId: string;
  signInWithGoogle(scopes: string[]): Promise<{ access: string; refresh?: string; expiresIn: number; email?: string } | null>;
  refreshGoogle(refreshToken: string): Promise<{ access: string; expiresIn: number }>;
}
const desktop: DesktopBridge | undefined = Platform.OS === 'web' && typeof window !== 'undefined' ? (window as { lessonbookDesktop?: DesktopBridge }).lessonbookDesktop : undefined;

/** Client ID built into this build (EXPO_PUBLIC_* are inlined by Expo, so each must be referenced literally). */
export const builtInClientId: string | undefined =
  (desktop ? desktop.clientId : (Platform.select({
    web: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB,
    ios: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS,
    android: process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID,
  }) as string | undefined)) || undefined;

/** The teacher's own Client ID (Settings) overrides the built-in one. */
export async function getClientId(): Promise<string | undefined> {
  return (await getMeta('google_client_id')) || builtInClientId;
}
export const setCustomClientId = (id: string) => setMeta('google_client_id', id.trim() || null);

/** Where Google sends the teacher back. Web: our /oauth page (under the base path); native: the app's own URL scheme. */
export const redirectUri = () => (Platform.OS === 'web' ? webRedirectUri(window.location.origin) : `${BUNDLE_ID}:/oauth`);

/** URL fragment at app start: expo-router drops it while normalizing the URL, before /oauth can read it. */
export const initialUrlHash = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.hash : '';

const saveTokens = (t: Tokens) => setSecret('google_tokens', JSON.stringify(t));
const loadTokens = async (): Promise<Tokens | null> => JSON.parse((await getSecret('google_tokens')) ?? 'null');
const clearGoogle = () => setSecret('google_tokens', null);

/**
 * Start sign-in. Web: full-page redirect (popups lose their opener under COOP), resolved later by
 * finishWebSignIn() on /oauth. Native: system browser + PKCE code exchange; returns when connected.
 */
export async function signIn(): Promise<boolean> {
  const clientId = await getClientId();
  if (!clientId) throw new SyncError('auth', 'no client id');
  if (desktop) {
    const r = await desktop.signInWithGoogle(SCOPES); // null = the teacher denied access
    if (!r) return false;
    await saveTokens({ access: r.access, refresh: r.refresh, expiresAt: Date.now() + r.expiresIn * 1000 });
    if (r.email) await setMeta('google_account', r.email);
    else await rememberAccount(r.access);
    return true;
  }
  if (Platform.OS === 'web') {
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
  const request = new AuthSession.AuthRequest({
    clientId,
    redirectUri: redirectUri(),
    scopes: SCOPES,
    usePKCE: true,
    extraParams: { access_type: 'offline' },
  });
  const result = await request.promptAsync(discovery);
  if (result.type !== 'success') return false;
  const res = await AuthSession.exchangeCodeAsync(
    { clientId, code: result.params.code, redirectUri: redirectUri(), extraParams: { code_verifier: request.codeVerifier! } },
    discovery,
  );
  await saveTokens({ access: res.accessToken, refresh: res.refreshToken, expiresAt: Date.now() + (res.expiresIn ?? 3600) * 1000 });
  await rememberAccount(res.accessToken);
  return true;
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

/** Web: where the teacher started signing in. */
export function takeReturnPath(): string {
  const p = sessionStorage.getItem('google_oauth_return');
  sessionStorage.removeItem('google_oauth_return');
  return p && p !== '/oauth' ? p : '/';
}

/** Web: read the token Google put in the URL fragment. Returns false for a foreign or tampered redirect. */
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

/** A valid access token: cached, refreshed (native), or SyncError('auth') when the teacher must sign in again. */
export async function getAccessToken(forceRefresh = false): Promise<string> {
  const t = await loadTokens();
  if (!t) throw new SyncError('auth');
  if (!forceRefresh && t.expiresAt - Date.now() > 60_000) return t.access;
  const clientId = await getClientId();
  if (!t.refresh || !clientId) throw new SyncError('auth'); // the browser implicit flow has no refresh token
  try {
    if (desktop) {
      const res = await desktop.refreshGoogle(t.refresh);
      await saveTokens({ access: res.access, refresh: t.refresh, expiresAt: Date.now() + res.expiresIn * 1000 });
      return res.access;
    }
    const res = await AuthSession.refreshAsync({ clientId, refreshToken: t.refresh }, discovery);
    await saveTokens({ access: res.accessToken, refresh: res.refreshToken ?? t.refresh, expiresAt: Date.now() + (res.expiresIn ?? 3600) * 1000 });
    return res.accessToken;
  } catch (e) {
    // invalid_grant = access revoked; anything else is likely the network
    throw new SyncError(/invalid_grant|invalid_client/i.test(String(e)) ? 'auth' : 'offline');
  }
}

/** Forget tokens and tell Google to revoke them (best effort). */
export async function signOut() {
  const t = await loadTokens();
  await clearGoogle();
  await setMeta('google_account', null);
  const token = t?.refresh ?? t?.access;
  if (token) await fetch(`${discovery.revocationEndpoint}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
}
