import * as Crypto from 'expo-crypto';
import * as SQLite from 'expo-sqlite';
import { useEffect, useState } from 'react';

import * as clock from './hlc';
import { COLUMNS, MIGRATIONS, type Rows, type TableName, TABLES } from './schema';

type Param = string | number | null;

let db: SQLite.SQLiteDatabase | null = null;
let deviceId = '';

export function getDb(): SQLite.SQLiteDatabase {
  if (!db) throw new Error('Database not opened; call openDb() first');
  return db;
}

export const getDeviceId = () => deviceId;
export const newId = () => Crypto.randomUUID();
export const nowIso = () => new Date().toISOString();

let opening: Promise<void> | null = null;

/** Open (and migrate) the local database. Idempotent and safe to call concurrently; a failed open can be retried. */
export function openDb(name = 'lessonbook.db'): Promise<void> {
  opening ??= doOpen(name).catch((e) => {
    opening = null;
    throw e;
  });
  return opening;
}

async function doOpen(name: string): Promise<void> {
  const d = await openWithRetry(name);
  await d.execAsync('PRAGMA journal_mode = WAL;');
  const { user_version } = (await d.getFirstAsync<{ user_version: number }>('PRAGMA user_version'))!;
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    await d.withTransactionAsync(async () => {
      await d.execAsync(MIGRATIONS[v]);
      await d.execAsync(`PRAGMA user_version = ${v + 1}`);
    });
  }
  db = d;
  deviceId = (await getMeta('device_id')) ?? '';
  if (!deviceId) {
    deviceId = newId().slice(0, 8);
    await setMeta('device_id', deviceId);
  }
  const highest = await d.getFirstAsync<{ s: string | null }>(
    `SELECT MAX(s) AS s FROM (${TABLES.map((t) => `SELECT MAX(updated_at) AS s FROM ${t}`).join(' UNION ALL ')})`,
  );
  clock.initClock(deviceId, highest?.s);
}

/**
 * On web the database file is an OPFS access handle that the previous page's worker may still
 * hold for a moment after a reload (or another tab holds it). Retry briefly before giving up.
 */
async function openWithRetry(name: string): Promise<SQLite.SQLiteDatabase> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await SQLite.openDatabaseAsync(name);
    } catch (e) {
      if (attempt >= 8) throw e;
      await new Promise((r) => setTimeout(r, 150 * (attempt + 1)));
    }
  }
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

export const query = <T>(sql: string, params: Param[] = []) => getDb().getAllAsync<T>(sql, params);
export const first = <T>(sql: string, params: Param[] = []) => getDb().getFirstAsync<T>(sql, params);

/** Live query: re-runs whenever data changes. `undefined` while loading. */
export function useQuery<T>(sql: string, params: Param[] = []): T[] | undefined {
  const [rows, setRows] = useState<T[]>();
  const key = sql + '\u0000' + JSON.stringify(params);
  useEffect(() => {
    let alive = true;
    const run = () =>
      query<T>(sql, params).then((r) => alive && setRows(r), (e) => console.error('useQuery', sql, e));
    run();
    const off = subscribe(run);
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
    const r = await getDb().runAsync(`UPDATE ${table} SET ${set} WHERE id = ?`, [...values, stamp, 0, id]);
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
  await getDb().runAsync(`INSERT INTO ${table} (${all.join(', ')}) VALUES (${all.map(() => '?').join(', ')})`, [id, ...values, stamp, 0]);
  notify();
  return id;
}

/** Soft delete (tombstone) so the deletion syncs. */
export async function remove(table: TableName, id: string): Promise<void> {
  await getDb().runAsync(`UPDATE ${table} SET deleted = 1, updated_at = ? WHERE id = ?`, [clock.now(), id]);
  notify();
}

let txQueue: Promise<unknown> = Promise.resolve();

/**
 * Run fn atomically, one transaction at a time: SQLite has one transaction per connection, so two
 * overlapping withTransactionAsync calls would BEGIN/COMMIT over each other ("no transaction is active").
 * Listeners are notified once at the end. Do not call transaction() from inside fn (it would wait on itself).
 */
export function transaction(fn: () => Promise<void>): Promise<void> {
  const run = txQueue.then(async () => {
    batching++;
    try {
      await getDb().withTransactionAsync(fn);
    } finally {
      if (--batching === 0 && pending) {
        pending = false;
        notify();
      }
    }
  });
  txQueue = run.catch(() => undefined);
  return run;
}

// ---- local-only metadata (never synced) -----------------------------------

export async function getMeta(key: string): Promise<string | null> {
  const r = await getDb().getFirstAsync<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]);
  return r?.value ?? null;
}

export async function setMeta(key: string, value: string | null): Promise<void> {
  if (value === null) await getDb().runAsync('DELETE FROM meta WHERE key = ?', [key]);
  else await getDb().runAsync('INSERT OR REPLACE INTO meta (key, value) VALUES (?, ?)', [key, value]);
}

