import { useEffect, useState, useSyncExternalStore } from 'react';

import * as clock from './hlc';
import { isContended, type OpenInfo, type Param, type Request, type Result } from './protocol';
import { COLUMNS, MIGRATIONS, type Rows, type TableName, TABLES } from './schema';

// ---- worker RPC -----------------------------------------------------------

type Distribute<T> = T extends unknown ? Omit<T, 'id'> : never;

let worker: Worker | null = null;
let deviceId = '';
let seq = 0;
const inflight = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>();

function call<T>(req: Distribute<Request>): Promise<T> {
  const w = worker;
  // Between a close and the reopen (page restored from the back/forward cache, another tab took over) wait for the new worker.
  if (!w) return restarting ? restarting.then(() => call<T>(req)) : Promise.reject(new Error('Database not opened; call openDb() first'));
  return new Promise<T>((resolve, reject) => {
    const id = ++seq;
    inflight.set(id, { resolve: resolve as (v: never) => void, reject });
    w.postMessage({ ...req, id });
  });
}

function onResult({ data }: MessageEvent<Result>) {
  const p = inflight.get(data.id);
  if (!p) return;
  inflight.delete(data.id);
  if (data.ok) p.resolve(data.value as never);
  else p.reject(new Error(data.error));
}

/** Rejection of calls in flight when the database closes (page unload, another tab took it over). */
class DbClosedError extends Error {
  constructor() {
    super('Database closed');
  }
}

/** `settle: false` keeps the calls in flight pending: the page is going away, and rejecting them only makes Firefox log an uncaught error on every reload. */
function stopWorker(settle = true) {
  worker?.terminate();
  worker = null;
  if (!settle) return;
  for (const p of inflight.values()) p.reject(new DbClosedError());
  inflight.clear();
}

// Background work (sync, reminders, payday) can be mid-query when the database closes; that is expected, not an error.
globalThis.addEventListener?.('unhandledrejection', (e) => e.reason instanceof DbClosedError && e.preventDefault());

// Release the OPFS handles and the lock promptly whenever the page goes away, also into the back/forward cache (the Google sign-in
// redirect): a frozen page that kept them would make the next load of the app (the /oauth return) see a busy database.
globalThis.addEventListener?.('pagehide', () => {
  releaseLock?.();
  releaseLock = null;
  stopWorker(false); // a page restored from the back/forward cache rejects them in restart()
});
globalThis.addEventListener?.('pageshow', (e) => (e as PageTransitionEvent).persisted && restart(true));

export const getDeviceId = () => deviceId;
export const newId = () => crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

// ---- status ---------------------------------------------------------------

export interface DbStatus {
  /** 'locked': another tab owns the database. */
  state: 'opening' | 'ready' | 'locked' | 'error';
  /** Running without persistence (OPFS unavailable): data is lost on reload. */
  memory: boolean;
  error: string | null;
}

let status: DbStatus = { state: 'opening', memory: false, error: null };
const statusListeners = new Set<() => void>();

function setStatus(next: Partial<DbStatus>) {
  status = { ...status, ...next };
  statusListeners.forEach((fn) => fn());
}

export function useDbStatus(): DbStatus {
  return useSyncExternalStore(
    (fn) => {
      statusListeners.add(fn);
      return () => statusListeners.delete(fn);
    },
    () => status,
  );
}

// ---- single-tab ownership (Web Locks) --------------------------------------

const LOCK = 'lessonbook-db';
let claim: (() => void) | null = null;
let releaseLock: (() => void) | null = null;

/** Request the lock and hold it until released (page hide) or stolen. A rejection after we held it (AbortError) means another tab stole it. */
function holdLock(opts: LockOptions, granted: (got: boolean) => void) {
  let held = false;
  navigator.locks
    .request(LOCK, opts, (l) => {
      held = !!l;
      granted(held);
      return l ? new Promise<void>((release) => (releaseLock = release)) : undefined;
    })
    .catch((e) => {
      console.warn('db lock', held, e);
      if (held) restart(false);
    });
}

/** Resolves once this tab owns the lock; reports 'locked' meanwhile when another tab does. */
function acquire(tryFirst: boolean): Promise<void> {
  return new Promise((resolve) => {
    const queue = () => {
      setStatus({ state: 'locked' });
      claim = () => holdLock({ steal: true }, () => resolve());
      holdLock({}, () => resolve());
    };
    if (tryFirst) holdLock({ ifAvailable: true }, (got) => (got ? resolve() : queue()));
    else queue();
  });
}

/** Close and open again: another tab took the database ("Use here" there), or the page came back from the back/forward cache. */
function restart(tryFirst: boolean) {
  stopWorker();
  const p = (async () => {
    if (navigator.locks) await acquire(tryFirst);
    await start();
    notify();
  })().catch(fail);
  opening = restarting = p;
  void p.then(() => restarting === p && (restarting = null));
}

/** "Use here": take the database from the tab that owns it. */
export function claimDb() {
  claim?.();
}

// ---- open -----------------------------------------------------------------

let opening: Promise<void> | null = null;
/** The reopen in progress, if any: calls made meanwhile wait for it. */
let restarting: Promise<void> | null = null;

function fail(e: unknown) {
  opening = null;
  stopWorker();
  setStatus({ state: 'error', error: e instanceof Error ? e.message : String(e) });
}

/** Open (and migrate) the local database. Idempotent and safe to call concurrently; a failed open can be retried. */
export function openDb(): Promise<void> {
  if (!opening) {
    setStatus({ state: 'opening', error: null });
    opening = (async () => {
      if (navigator.locks) await acquire(true);
      await start();
    })().catch((e) => {
      fail(e);
      throw e;
    });
  }
  return opening;
}

async function start() {
  let info: OpenInfo;
  for (;;) {
    const w = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
    w.onmessage = onResult;
    w.onerror = (e) => console.error('db worker', e.message);
    worker = w;
    info = await call<OpenInfo>({ op: 'open' });
    if (!info.busy) break;
    // Another live instance of the app still holds the files (and no Web Lock told us): wait for it instead of faking an empty database.
    stopWorker();
    setStatus({ state: 'locked' });
    await new Promise((r) => setTimeout(r, 2000));
  }
  const { memory } = info;
  const { user_version } = (await first<{ user_version: number }>('PRAGMA user_version'))!;
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    await call({
      op: 'batch',
      stmts: [{ sql: MIGRATIONS[v] }, { sql: `PRAGMA user_version = ${v + 1}` }],
    });
  }
  deviceId = (await getMeta('device_id')) ?? '';
  if (!deviceId) {
    deviceId = newId().slice(0, 8);
    await setMeta('device_id', deviceId);
  }
  const highest = await first<{ s: string | null }>(
    `SELECT MAX(s) AS s FROM (${TABLES.map((t) => `SELECT MAX(updated_at) AS s FROM ${t}`).join(' UNION ALL ')})`,
  );
  clock.initClock(deviceId, highest?.s);
  setStatus({ state: 'ready', memory, error: null });
}

// ---- erase ------------------------------------------------------------------

/** Erasing was refused or failed because another window of the app is open: nothing was deleted. */
export class EraseBlockedError extends Error {
  constructor() {
    super('Another window holds the database');
  }
}

/** Throws EraseBlockedError while another window of the app waits for this one's database (it would reopen an empty one). */
export async function assertNoOtherWindow(): Promise<void> {
  if (navigator.locks && (await navigator.locks.query()).pending?.some((l) => l.name === LOCK)) throw new EraseBlockedError();
}

/**
 * Delete the local database files (every table, setting and sync token with them). The caller reloads the app afterwards:
 * until then calls wait instead of failing. Another window (waiting for the lock, or still holding the files) blocks it
 * with EraseBlockedError; any other failure leaves the app running on a reopened database.
 */
export async function eraseDatabase(): Promise<void> {
  await assertNoOtherWindow();
  try {
    await call({ op: 'erase' });
  } catch (e) {
    releaseLock?.();
    releaseLock = null;
    restart(true); // the worker closed its database before failing
    throw isContended(e) ? new EraseBlockedError() : e;
  }
  stopWorker(false); // the lock stays held until the page goes
  opening = restarting = new Promise(() => {}); // background work waits for the reload instead of failing
}

// ---- change notification -------------------------------------------------

const listeners = new Set<() => void>();
let batching = 0;
let pending = false;

/** Subscribe to any data change (local writes, sync merges). Returns unsubscribe. */
export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Tell live queries that data changed. Call after raw writes that bypass save()/remove(). */
export function notify() {
  if (batching) pending = true;
  else listeners.forEach((fn) => fn());
}

// ---- reads ----------------------------------------------------------------

export const query = <T>(sql: string, params: Param[] = []) => call<T[]>({ op: 'all', sql, params });
export const first = <T>(sql: string, params: Param[] = []) => call<T | null>({ op: 'first', sql, params });

/** Raw write (UPDATE/INSERT/DELETE) for code that must bypass save(); call notify() afterwards. */
export const run = (sql: string, params: Param[] = []) => call<{ changes: number }>({ op: 'run', sql, params });

/** Live query: re-runs whenever data changes. `undefined` while loading. */
export function useQuery<T>(sql: string, params: Param[] = []): T[] | undefined {
  const [rows, setRows] = useState<T[]>();
  const key = sql + '\u0000' + JSON.stringify(params);
  useEffect(() => {
    let alive = true;
    // A closed database (page unloading, or another tab took over) is expected, not an error worth logging.
    const go = () => query<T>(sql, params).then((r) => alive && setRows(r), (e) => e.message !== 'Database closed' && console.error('useQuery', sql, e));
    go();
    const off = subscribe(go);
    return () => {
      alive = false;
      off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return rows;
}

/** Live single row. `undefined` while loading, `null` when not found. */
export function useFirst<T>(sql: string, params: Param[] = []): T | null | undefined {
  const rows = useQuery<T>(sql, params);
  return rows === undefined ? undefined : (rows[0] ?? null);
}

// ---- writes ---------------------------------------------------------------

type Writable<T extends TableName> = Partial<Omit<Rows[T], 'updated_at' | 'deleted'>> & { id?: string };

/**
 * Update an existing row with only the given columns, or insert it; stamps updated_at with the
 * clock and clears `deleted` (so re-adding a removed join row revives it). New rows get an id
 * (returned) and `created_at` when the table has one. A plain UPDATE comes first because an
 * INSERT … ON CONFLICT would trip NOT NULL columns missing from a partial row.
 */
export async function save<T extends TableName>(table: T, row: Writable<T>): Promise<string> {
  const id = row.id ?? newId();
  const known = COLUMNS[table] as readonly string[];
  const cols = known.filter((c) => (row as Record<string, unknown>)[c] !== undefined);
  const values = cols.map((c) => (row as Record<string, Param>)[c]);
  const stamp = clock.now();
  if (row.id) {
    const set = [...cols, 'updated_at', 'deleted'].map((c) => `${c} = ?`).join(', ');
    const r = await run(`UPDATE ${table} SET ${set} WHERE id = ?`, [...values, stamp, 0, id]);
    if (r.changes) {
      notify();
      return id;
    }
  }
  if (known.includes('created_at') && !cols.includes('created_at')) {
    cols.push('created_at');
    values.push(nowIso());
  }
  const all = ['id', ...cols, 'updated_at', 'deleted'];
  await run(`INSERT INTO ${table} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})`, [id, ...values, stamp, 0]);
  notify();
  return id;
}

/** Soft delete (tombstone) so the deletion syncs. */
export async function remove(table: TableName, id: string): Promise<void> {
  await run(`UPDATE ${table} SET deleted = 1, updated_at = ? WHERE id = ?`, [clock.now(), id]);
  notify();
}

let txQueue: Promise<unknown> = Promise.resolve();

/**
 * Run fn atomically, one transaction at a time: SQLite has one transaction per connection, so two
 * overlapping transactions would BEGIN/COMMIT over each other. Listeners are notified once at the
 * end. Do not call transaction() from inside fn (it would wait on itself).
 */
export function transaction(fn: () => Promise<void>): Promise<void> {
  const go = txQueue.then(async () => {
    batching++;
    try {
      await call({ op: 'exec', sql: 'BEGIN' });
      try {
        await fn();
      } catch (e) {
        await call({ op: 'exec', sql: 'ROLLBACK' }).catch(() => undefined);
        throw e;
      }
      await call({ op: 'exec', sql: 'COMMIT' });
    } finally {
      if (--batching === 0 && pending) {
        pending = false;
        notify();
      }
    }
  });
  txQueue = go.catch(() => undefined);
  return go;
}

// ---- local-only metadata (never synced) -----------------------------------

export async function getMeta(key: string): Promise<string | null> {
  const r = await first<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function setMeta(key: string, value: string | null): Promise<void> {
  if (value === null) await run('DELETE FROM meta WHERE key = ?', [key]);
  else await run('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
}
