import { getMeta, setMeta } from '@/db/db';

import { expiryOutcome, isFresh, isRefusal, parseSilent, parseTokens, shouldRenew, type SilentTry, type Tokens, type Trigger } from './auth';
import { getSecret, setSecret } from './secrets';
import { setSyncStatus } from './status';
import { SyncError } from './types';
import { appPath, webRedirectUri } from './webPath';

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
const SCOPES = [DRIVE_SCOPE, 'openid', 'email']; // openid + email only to show which account is connected
const discovery = {
  authorizationEndpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
  userInfoEndpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
  revocationEndpoint: 'https://oauth2.googleapis.com/revoke',
};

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
const loadTokens = async () => parseTokens(await getSecret('google_tokens'));
const clearTokens = () => setSecret('google_tokens', null);

const setSilent = (v: SilentTry | null) => setMeta('google_silent', v && JSON.stringify(v));

/** Full-page redirect to Google (popups lose their opener under COOP), resolved later by finishWebSignIn() on /oauth. */
async function redirectToGoogle(silent: boolean) {
  const clientId = await getClientId();
  if (!clientId) throw new SyncError('auth', 'no client id');
  const state = crypto.randomUUID();
  sessionStorage.setItem('google_oauth_state', state);
  // Come back to exactly where we were: path, query and the page behind an open sheet (router state), so a deep link survives.
  const { background } = (window.history.state?.usr ?? {}) as { background?: unknown };
  sessionStorage.setItem('google_oauth_return', JSON.stringify({ to: appPath(window.location.pathname) + window.location.search, state: background ? { background } : null }));
  sessionStorage.setItem('google_oauth_silent', silent ? '1' : '');
  const q = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri(),
    response_type: 'token',
    scope: SCOPES.join(' '),
    state,
    include_granted_scopes: 'true',
  });
  const account = await getAccount();
  if (account) q.set('login_hint', account); // skips the account chooser
  if (silent) q.set('prompt', 'none'); // no UI: Google answers with a token, or with an error when it needs the teacher
  setSyncStatus({ redirecting: true }); // from here until the page is gone, nothing may report an error (an aborted fetch is just the page leaving)
  window.location.assign(`${discovery.authorizationEndpoint}?${q}`);
}

/** Interactive sign-in: starts the redirect (the page is leaving, `redirecting` is set) or throws before leaving. */
export const signIn = () => redirectToGoogle(false);

const readSilent = async () => parseSilent(await getMeta('google_silent'));

/** A sheet is open or a field has focus: leaving the page now would drop what is being typed. */
const isBusy = () => !!document.querySelector('dialog[open]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable]');

/**
 * Renew the token without asking, if this is a moment where nobody can notice (see auth.ts): the implicit flow has no
 * refresh token, so renewing is one `prompt=none` round trip that succeeds while the teacher's Google session lives.
 * True when the page is leaving for that.
 */
export async function renewIfDue(trigger: Trigger, connected: boolean, awayMs = 0, now = Date.now()): Promise<boolean> {
  const ok = shouldRenew({
    trigger,
    now,
    connected,
    online: navigator.onLine,
    tokens: await loadTokens(),
    silent: await readSilent(),
    busy: isBusy(),
    awayMs,
  });
  if (!ok || !(await getClientId())) return false;
  await setSilent({ at: now, failed: false });
  await redirectToGoogle(true);
  return true;
}

/** 'ok': a usable token. Otherwise why not: 'pending' (renewed quietly at the next launch or resume) or 'sign-in' (the teacher must act). */
export async function authHealth(): Promise<'ok' | 'pending' | 'sign-in'> {
  if (isFresh(await loadTokens(), Date.now())) return 'ok';
  return expiryOutcome(await readSilent());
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

/** Where the teacher was when sign-in started: the route to return to, and the router state (the page behind a sheet). */
export function takeReturn(): { to: string; state: unknown } {
  const raw = sessionStorage.getItem('google_oauth_return');
  sessionStorage.removeItem('google_oauth_return');
  try {
    const r = JSON.parse(raw ?? 'null');
    if (typeof r?.to === 'string' && !r.to.startsWith('/oauth')) return { to: r.to, state: r.state ?? undefined };
  } catch {
    /* an old or foreign value: go to Today */
  }
  return { to: '/', state: undefined };
}

/** What /oauth found in the redirect: a token, Google's refusal of a silent attempt, or something foreign. */
export type SignInResult = 'signed-in' | 'silent-refused' | 'failed';

/** Read the token Google put in the URL fragment. 'failed' for a foreign or tampered redirect or a refused interactive sign-in. */
export async function finishWebSignIn(hash: string): Promise<SignInResult> {
  const p = new URLSearchParams(hash.replace(/^#/, ''));
  const state = sessionStorage.getItem('google_oauth_state');
  const silent = sessionStorage.getItem('google_oauth_silent') === '1';
  sessionStorage.removeItem('google_oauth_state');
  sessionStorage.removeItem('google_oauth_silent');
  if (!state || p.get('state') !== state) return 'failed';
  const access = p.get('access_token');
  if (!access) {
    if (!silent || !isRefusal(p.get('error'))) return 'failed'; // an interactive no, or a hiccup on Google's side: not a refusal
    await setSilent({ at: Date.now(), failed: true }); // login_required / interaction_required / consent_required: only the teacher can continue
    return 'silent-refused';
  }
  await saveTokens({ access, expiresAt: Date.now() + (Number(p.get('expires_in')) || 3600) * 1000 });
  // A silent renewal keeps its stamp so Drive answering 401 right after it cannot start another redirect (a loop); an interactive sign-in starts afresh.
  await setSilent(silent ? { at: Date.now(), failed: false } : null);
  await rememberAccount(access);
  return 'signed-in';
}

/**
 * A valid access token, or SyncError('auth') when the teacher must sign in again, SyncError('offline') when that cannot be
 * tried now. `forceRefresh` means Drive answered 401: the token is dead whatever its clock says, so it is dropped.
 */
export async function getAccessToken(forceRefresh = false): Promise<string> {
  let t = await loadTokens();
  if (forceRefresh && t) {
    await clearTokens();
    t = null;
  }
  if (isFresh(t, Date.now())) return t.access;
  throw new SyncError(navigator.onLine ? 'auth' : 'offline');
}

/** Forget tokens and tell Google to revoke them (best effort). */
export async function signOut() {
  const t = await loadTokens();
  await clearTokens();
  await setSilent(null);
  await setMeta('google_account', null);
  const token = t?.access;
  if (token) await fetch(`${discovery.revocationEndpoint}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
}
