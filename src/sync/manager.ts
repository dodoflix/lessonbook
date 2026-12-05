import { getDeviceId, getMeta, setMeta, subscribe } from '@/db/db';

import { driveTarget } from './drive';
import { type Store, syncRound } from './engine';
import { authHealth, finishWebSignIn, getAccessToken, getAccount, initialUrlHash, renewIfDue, signIn, signOut } from './google';
import { getSyncStatus, setSyncStatus } from './status';
import { dbStore } from './store';
import { SyncError } from './types';
import { appPath } from './webPath';
import { eraseDrive, removeWipeMarker } from './wipe';

const DEBOUNCE_MS = 5000;
const FOREGROUND_MIN_GAP_MS = 15_000;

let started = false;
let running: Promise<void> | null = null;
let rerun = false;
let selfWriting = false;
let lastAttempt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
/** An erase is under way: no round may start (it would upload what is being erased). */
let paused = false;

/** The database store, with sync's own merge writes excluded from the "local change" trigger. */
function guardedStore(): Store {
  const store = dbStore();
  const apply = store.apply;
  store.apply = async (changes, max) => {
    selfWriting = true;
    try {
      await apply(changes, max);
    } finally {
      selfWriting = false;
    }
  };
  return store;
}

/** Token unusable: stay calm. Pending (quiet) until the next launch or resume renews it, or "sign in again" when only the teacher can fix it. */
async function markAuthLost() {
  const health = await authHealth();
  if (health === 'ok') return; // a sign-in finished meanwhile
  const sign = health === 'sign-in';
  setSyncStatus({ state: sign ? 'error' : 'idle', error: sign ? 'auth' : null, needsSignIn: sign, pending: !sign });
}

/** Run a sync round now: pull and merge every other device's file, then publish ours. Never throws. */
export function syncNow(manual = true): Promise<void> {
  const s = getSyncStatus();
  if (!s.connected) return Promise.resolve();
  if (paused || s.redirecting || (!manual && (s.needsSignIn || s.error === 'wiped'))) return Promise.resolve(); // leaving for Google: a round now would only be cut off; 'wiped' waits for the teacher (Sync now re-checks)
  if (running) {
    rerun = true;
    return running;
  }
  lastAttempt = Date.now();
  running = (async () => {
    try {
      if ((await authHealth()) !== 'ok') {
        // Mid-use expiry never redirects (that would interrupt work). Only a tap on Sync now renews on the spot.
        if (manual && (await renewIfDue('manual', true))) return;
        await markAuthLost();
        return;
      }
      setSyncStatus({ state: 'syncing', error: null, needsSignIn: false, pending: false });
      const result = await syncRound(driveTarget(getAccessToken), guardedStore());
      if (result.wiped) {
        setSyncStatus({ state: 'idle', error: 'wiped', needsSignIn: false, pending: false });
        return;
      }
      const at = Date.now();
      await setMeta('sync_last', String(at));
      setSyncStatus({ state: 'idle', lastSyncedAt: at, skipped: result.skipped, error: null, pending: false });
    } catch (e) {
      if (getSyncStatus().redirecting) return; // the page is navigating away: aborted requests are not errors
      const err = e instanceof SyncError ? e : new SyncError('unknown', String(e));
      if (err.code === 'auth') return markAuthLost(); // Drive said 401: the token is dropped, changes wait for the next launch or resume
      if (err.code === 'unknown') console.error('sync failed', e);
      setSyncStatus({ state: err.code === 'offline' ? 'offline' : 'error', error: err.code, needsSignIn: err.needsSignIn });
    } finally {
      running = null;
      if (rerun) {
        rerun = false;
        void syncNow(false);
      }
    }
  })();
  return running;
}

/**
 * Before the app UI renders: if Drive is connected and its token is gone or about to go, renew it quietly now, while the
 * loading screen shows (the page leaves for Google and returns to this very URL). True when the page is leaving.
 */
export async function renewAtBoot(): Promise<boolean> {
  if (appPath(window.location.pathname) === '/oauth' || (await getMeta('sync_on')) !== '1') return false;
  if (!(await renewIfDue('boot', true))) return false;
  // Back/forward restored this page instead (the teacher pressed Back from Google): carry on as a normal start.
  await new Promise((r) => window.addEventListener('pageshow', r, { once: true }));
  return false;
}

/** Load the saved connection and wire the triggers (start, foreground, debounced local changes). Call once after openDb. */
export async function startSync() {
  if (started) return;
  started = true;
  const connected = (await getMeta('sync_on')) === '1';
  setSyncStatus({ connected, account: await getAccount(), lastSyncedAt: Number(await getMeta('sync_last')) || null });
  if (connected && appPath(window.location.pathname) !== '/oauth' && (await authHealth()) !== 'ok') await markAuthLost(); // /oauth is mid-sign-in: its own result decides

  const foreground = () => {
    if (Date.now() - lastAttempt > FOREGROUND_MIN_GAP_MS) void syncNow(false);
  };
  window.addEventListener('focus', foreground);
  window.addEventListener('pageshow', (e) => e.persisted && setSyncStatus({ redirecting: false })); // Back from Google restored this page
  // Coming back after a while reads as relaunching the app, so that is the moment to renew an expiring token.
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    const away = hiddenAt ? Date.now() - hiddenAt : 0;
    hiddenAt = 0;
    void renewIfDue('resume', getSyncStatus().connected, away).then((leaving) => leaving || foreground(), foreground);
  });
  subscribe(() => {
    if (selfWriting || !getSyncStatus().connected) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(false), DEBOUNCE_MS);
  });
  if (appPath(window.location.pathname) !== '/oauth') void syncNow(false); // the /oauth return stores the new token first and syncs itself
}

async function activate() {
  await setMeta('sync_on', '1');
  setSyncStatus({ connected: true, state: 'idle', error: null, needsSignIn: false, pending: false, skipped: 0, account: await getAccount() });
}

/**
 * Sign in with Google: a full-page redirect, finished by the /oauth route, which stores the token, pulls and merges every
 * other device's data before this device publishes anything (so a new device ends up with the teacher's data) and runs
 * the first sync. Resolves true once the page is leaving (status.redirecting is set); rejects when it could not start.
 */
export async function connectGoogle(): Promise<boolean> {
  await signIn();
  return true;
}

/** Called by the /oauth route: stores the token Google put in the URL fragment, then runs the first sync. */
export async function completeGoogleWebSignIn(): Promise<boolean> {
  const result = await finishWebSignIn(initialUrlHash);
  if (result === 'silent-refused') setSyncStatus({ state: 'error', error: 'auth', needsSignIn: true, pending: false }); // the Google session ended: now (and only now) ask
  if (result !== 'signed-in') return false;
  await activate();
  void syncNow();
  return true;
}

/** Stop syncing and sign out. Data on this device and the files already in Drive stay untouched. */
export async function disconnectGoogle() {
  clearTimeout(timer);
  await signOut();
  for (const k of ['sync_on', 'sync_seen', 'sync_own_print', 'sync_last']) await setMeta(k, null);
  setSyncStatus({ connected: false, state: 'idle', error: null, needsSignIn: false, pending: false, lastSyncedAt: null, skipped: 0, account: null });
}

/** Stop syncing before an erase and wait for the round in flight, so nothing is uploaded while data is being deleted. */
export async function pauseSync() {
  paused = true;
  clearTimeout(timer);
  await running;
}

/** The erase did not happen: syncing carries on. */
export const resumeSync = () => {
  paused = false;
};

/** Delete every Lessonbook file in Drive (all devices), leave the erase marker, forget the Google sign-in. Throws before touching anything local. */
export async function eraseDriveData() {
  await eraseDrive(driveTarget(getAccessToken), getDeviceId());
  await signOut();
}

/** Another device erased Drive and this one keeps its data: drop the marker, resume, and upload this device's file again. */
export async function keepAndUpload() {
  await removeWipeMarker(driveTarget(getAccessToken));
  setSyncStatus({ error: null });
  await syncNow();
}
