import { AppState, Platform } from 'react-native';

import { getMeta, setMeta, subscribe } from '@/db/db';

import { driveTarget } from './drive';
import { type Store, syncRound } from './engine';
import { finishWebSignIn, getAccessToken, getAccount, initialUrlHash, signIn, signOut } from './google';
import { getSyncStatus, setSyncStatus } from './status';
import { dbStore } from './store';
import { SyncError } from './types';

const DEBOUNCE_MS = 5000;
const FOREGROUND_MIN_GAP_MS = 15_000;

let started = false;
let running: Promise<void> | null = null;
let rerun = false;
let selfWriting = false;
let lastAttempt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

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

/** Run a sync round now: pull and merge every other device's file, then publish ours. Never throws. */
export function syncNow(manual = true): Promise<void> {
  const s = getSyncStatus();
  if (!s.connected) return Promise.resolve();
  if (!manual && s.needsSignIn) return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  lastAttempt = Date.now();
  setSyncStatus({ state: 'syncing', error: null, needsSignIn: false });
  running = (async () => {
    try {
      const result = await syncRound(driveTarget(getAccessToken), guardedStore());
      const at = Date.now();
      await setMeta('sync_last', String(at));
      setSyncStatus({ state: 'idle', lastSyncedAt: at, skipped: result.skipped, error: null });
    } catch (e) {
      const err = e instanceof SyncError ? e : new SyncError('unknown', String(e));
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

/** Load the saved connection and wire the triggers (start, foreground, debounced local changes). Call once after openDb. */
export async function startSync() {
  if (started) return;
  started = true;
  setSyncStatus({
    connected: (await getMeta('sync_on')) === '1',
    account: await getAccount(),
    lastSyncedAt: Number(await getMeta('sync_last')) || null,
  });

  const foreground = () => {
    if (Date.now() - lastAttempt > FOREGROUND_MIN_GAP_MS) void syncNow(false);
  };
  if (Platform.OS === 'web') {
    window.addEventListener('focus', foreground);
    document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && foreground());
  } else {
    AppState.addEventListener('change', (s) => s === 'active' && foreground());
  }
  subscribe(() => {
    if (selfWriting || !getSyncStatus().connected) return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(false), DEBOUNCE_MS);
  });
  void syncNow(false);
}

async function activate() {
  await setMeta('sync_on', '1');
  setSyncStatus({ connected: true, state: 'idle', error: null, needsSignIn: false, skipped: 0, account: await getAccount() });
}

/**
 * Sign in with Google, then restore: every other device's data is pulled and merged before this
 * device publishes anything, so a new device ends up with the teacher's existing data.
 * Web: redirects to Google and returns through /oauth, which finishes the same way (resolves false here).
 * Native: resolves true once connected and the first sync did not fail.
 */
export async function connectGoogle(): Promise<boolean> {
  if (!(await signIn())) return false;
  await activate();
  await syncNow();
  return getSyncStatus().state !== 'error';
}

/** Called by the /oauth route: stores the token Google put in the URL fragment, then runs the first sync. */
export async function completeGoogleWebSignIn(): Promise<boolean> {
  if (!(await finishWebSignIn(initialUrlHash))) return false;
  await activate();
  void syncNow();
  return true;
}

/** Stop syncing and sign out. Data on this device and the files already in Drive stay untouched. */
export async function disconnectGoogle() {
  clearTimeout(timer);
  await signOut();
  for (const k of ['sync_on', 'sync_seen', 'sync_own_print', 'sync_last']) await setMeta(k, null);
  setSyncStatus({ connected: false, state: 'idle', error: null, needsSignIn: false, lastSyncedAt: null, skipped: 0, account: null });
}
