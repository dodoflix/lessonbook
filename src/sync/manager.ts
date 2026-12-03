import { AppState, Platform } from 'react-native';

import { getMeta, setMeta, subscribe } from '@/db/db';

import { type Store, syncRound } from './engine';
import { clearGoogle, finishWebSignIn, getAccessToken, initialUrlHash, signIn, signOut } from './google';
import { getSecret, setSecret } from './secrets';
import { getSyncStatus, setSyncStatus, type SyncKind } from './status';
import { dbStore } from './store';
import { openFolder, pickFolder, reconnectFolder } from './targets/folder';
import { driveTarget } from './targets/gdrive';
import { webdavTarget } from './targets/webdav';
import { type FolderRef, SyncError, type SyncTarget } from './types';

type Config =
  | { kind: 'none' }
  | { kind: 'folder'; folder: FolderRef }
  | { kind: 'gdrive' }
  | { kind: 'webdav'; url: string; user: string };

const DEBOUNCE_MS = 5000;
const FOREGROUND_MIN_GAP_MS = 15_000;

let config: Config = { kind: 'none' };
let started = false;
let running: Promise<void> | null = null;
let rerun = false;
let selfWriting = false;
let lastAttempt = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

const detailOf = (c: Config) => (c.kind === 'folder' ? c.folder.name : c.kind === 'webdav' ? new URL(c.url).host : '');

async function setConfig(next: Config) {
  config = next;
  await setMeta('sync_config', JSON.stringify(next));
  setSyncStatus({ kind: next.kind, detail: detailOf(next), state: 'idle', error: null, skipped: 0 });
}

async function buildTarget(): Promise<SyncTarget> {
  switch (config.kind) {
    case 'folder': {
      const { target, ref } = await openFolder(config.folder);
      if (ref !== config.folder) await setConfig({ kind: 'folder', folder: ref });
      return target;
    }
    case 'gdrive':
      return driveTarget(getAccessToken);
    case 'webdav':
      return webdavTarget({ url: config.url, user: config.user, password: (await getSecret('webdav_password')) ?? '' });
    default:
      throw new Error('no sync target');
  }
}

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

/** Run a sync round now. Never throws; progress and errors go to the status store. */
export function syncNow(manual = true): Promise<void> {
  if (config.kind === 'none') return Promise.resolve();
  if (!manual && getSyncStatus().state === 'reconnect') return Promise.resolve();
  if (running) {
    rerun = true;
    return running;
  }
  lastAttempt = Date.now();
  setSyncStatus({ state: 'syncing', error: null });
  running = (async () => {
    try {
      const result = await syncRound(await buildTarget(), guardedStore());
      const at = Date.now();
      await setMeta('sync_last', String(at));
      setSyncStatus({ state: 'idle', lastSyncedAt: at, skipped: result.skipped, error: null });
    } catch (e) {
      const err = e instanceof SyncError ? e : new SyncError('unknown', String(e));
      if (err.code === 'unknown') console.error('sync failed', e);
      setSyncStatus({ state: err.needsReconnect ? 'reconnect' : 'error', error: err.code });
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

/** Load the saved sync setup and wire the triggers (start, foreground, debounced local changes). Call once after openDb. */
export async function startSync() {
  if (started) return;
  started = true;
  config = JSON.parse((await getMeta('sync_config')) ?? '{"kind":"none"}');
  setSyncStatus({ kind: config.kind, detail: detailOf(config), lastSyncedAt: Number(await getMeta('sync_last')) || null });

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
    if (selfWriting || config.kind === 'none') return;
    clearTimeout(timer);
    timer = setTimeout(() => void syncNow(false), DEBOUNCE_MS);
  });
  void syncNow(false);
}

// ---- connecting ----------------------------------------------------------

/** Native folder picker, then the first sync. False when cancelled. */
export async function connectFolder(): Promise<boolean> {
  const folder = await pickFolder();
  if (!folder) return false;
  await setConfig({ kind: 'folder', folder });
  void syncNow();
  return true;
}

/** Checks the credentials with a real request first; throws SyncError (shown to the teacher) when they fail. */
export async function connectWebdav(url: string, user: string, password: string) {
  const clean = url.trim().replace(/\/+$/, '');
  new URL(clean); // throws on a malformed address
  await webdavTarget({ url: clean, user, password }).list();
  await setSecret('webdav_password', password);
  await setConfig({ kind: 'webdav', url: clean, user });
  void syncNow();
}

/** Native: opens the system browser and connects. Web: redirects away; /oauth finishes via completeGoogleWebSignIn. */
export async function connectGoogle(): Promise<boolean> {
  if (!(await signIn())) return false;
  await setConfig({ kind: 'gdrive' });
  void syncNow();
  return true;
}

/** Called by the /oauth route: reads the token Google put in the URL fragment. */
export async function completeGoogleWebSignIn(): Promise<boolean> {
  if (!(await finishWebSignIn(initialUrlHash))) return false;
  await setConfig({ kind: 'gdrive' });
  void syncNow();
  return true;
}

/** One-tap fix for the `reconnect` state. */
export async function reconnect() {
  if (config.kind === 'folder') {
    const folder = await reconnectFolder(config.folder);
    if (folder) {
      await setConfig({ kind: 'folder', folder });
      void syncNow();
    }
  } else if (config.kind === 'gdrive') await connectGoogle();
  else await disconnect(); // WebDAV: the password was refused; the teacher enters it again
}

/** Stop syncing. Local data and the files already in the target stay untouched. */
export async function disconnect() {
  clearTimeout(timer);
  if (config.kind === 'gdrive') await signOut();
  else await clearGoogle();
  await setSecret('webdav_password', null);
  for (const k of ['sync_seen', 'sync_own_print', 'sync_last']) await setMeta(k, null);
  await setConfig({ kind: 'none' });
  setSyncStatus({ lastSyncedAt: null });
}

export type { SyncKind };
