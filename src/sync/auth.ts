/**
 * Pure rules for the Google access token (no DB, no browser): when it can be used, and when the app may renew it
 * by leaving for Google and coming back (`prompt=none`).
 *
 * A static web app has no refresh token (the code flow needs a client secret; Google's auth page cannot be framed;
 * the token client needs a popup). So a renewal is a full-page round trip, and it only happens where nobody can
 * notice it: at launch (behind the loading screen) and when the app is brought back after a while. Never mid-use.
 */

export interface Tokens {
  access: string;
  /** epoch ms */
  expiresAt: number;
}

/** The last silent (`prompt=none`) renewal: `failed` once Google answered that it needs the teacher. */
export interface SilentTry {
  at: number;
  failed: boolean;
}

/** When the app may renew: at launch, when it comes back to the foreground, or when the teacher taps Sync now. */
export type Trigger = 'boot' | 'resume' | 'manual';

/** A token is reused until a minute before it expires, so a round never starts with one that dies halfway. */
const SKEW_MS = 60_000;
/** At launch, a token with less than this left is renewed (the loading screen hides it). */
const BOOT_AHEAD_MS = 10 * 60_000;
/** On resume, a token with less than this left is renewed, so it does not die in the session that follows. */
const RESUME_AHEAD_MS = 15 * 60_000;
/** Coming back sooner than this is not a "relaunch": a redirect would be noticed. */
const RESUME_AWAY_MS = 5 * 60_000;
/** One attempt per window: a redirect that never came back (offline, Google down) is not repeated sooner. */
const ATTEMPT_MS = 10 * 60_000;
/** After Google refused, the teacher is asked; the next launch an hour later tries silently again (the Google session may be back). */
const REFUSED_MS = 60 * 60_000;

export const isFresh = (t: Tokens | null, now: number): t is Tokens => !!t && t.expiresAt - now > SKEW_MS;

/**
 * Google answers a `prompt=none` request it cannot serve silently with one of these (in the URL fragment): the Google
 * session ended, or it needs the teacher on screen. Anything else (`temporarily_unavailable`, `server_error`, no
 * error at all) is a hiccup: not a refusal, so the teacher is not asked and the next launch simply tries again.
 */
const REFUSALS = ['login_required', 'account_selection_required', 'interaction_required', 'consent_required'];
export const isRefusal = (code: string | null) => !!code && REFUSALS.includes(code);

export interface RenewContext {
  trigger: Trigger;
  now: number;
  connected: boolean;
  online: boolean;
  tokens: Tokens | null;
  silent: SilentTry | null;
  /** A sheet is open or a field is focused: leaving would drop what is being typed. */
  busy: boolean;
  /** How long the page was hidden before this resume. */
  awayMs: number;
}

/** May the app leave for Google now to renew the token without asking? */
export function shouldRenew(c: RenewContext): boolean {
  if (!c.connected || !c.online) return false;
  if (c.silent?.failed && c.now - c.silent.at < REFUSED_MS) return false; // the Google session ended: the teacher is asked instead
  if (c.trigger === 'manual') return !isFresh(c.tokens, c.now); // a tap on Sync now is the teacher's own moment
  if (c.silent && c.now - c.silent.at < ATTEMPT_MS) return false; // never loop
  if (c.tokens && c.tokens.expiresAt - c.now > (c.trigger === 'boot' ? BOOT_AHEAD_MS : RESUME_AHEAD_MS)) return false;
  return c.trigger === 'boot' || (!c.busy && c.awayMs >= RESUME_AWAY_MS);
}

/**
 * What an unusable token means for the teacher: `pending` (changes stay local, renewal happens at the next launch or
 * resume, nothing is shown but a quiet "will sync soon"), or `sign-in` (Google refused the silent renewal): the
 * reconnect prompt and a calm "Reconnect" in Settings.
 */
export const expiryOutcome = (silent: SilentTry | null): 'pending' | 'sign-in' => (silent?.failed ? 'sign-in' : 'pending');

export const parseTokens = (raw: string | null): Tokens | null => {
  try {
    const t = JSON.parse(raw ?? 'null');
    return t && typeof t.access === 'string' && typeof t.expiresAt === 'number' ? t : null;
  } catch {
    return null;
  }
};

export const parseSilent = (raw: string | null): SilentTry | null => {
  try {
    const s = JSON.parse(raw ?? 'null');
    return s && typeof s.at === 'number' ? { at: s.at, failed: !!s.failed } : null;
  } catch {
    return null;
  }
};
