import { COLUMNS, TABLES } from '../db/schema';
import type { Row, Tables } from './types';

// HLC stamp: 13-digit ms, 4-char base36 counter, device id (see db/hlc.ts).
const STAMP = /^\d{13}\.[0-9a-z]{4}\./;

const isPrimitive = (v: unknown): v is string | number | null =>
  v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v));

/**
 * Defensive read of untrusted snapshot tables: keeps only known tables, valid rows and known
 * columns (columns from newer schemas are ignored, columns missing from older ones stay absent).
 */
export function normalizeTables(raw: unknown): Tables {
  const out: Tables = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const table of TABLES) {
    const rows = (raw as Record<string, unknown>)[table];
    if (!Array.isArray(rows)) continue;
    const clean: Row[] = [];
    for (const r of rows) {
      if (!r || typeof r !== 'object') continue;
      const { id, updated_at, deleted } = r as Record<string, unknown>;
      if (typeof id !== 'string' || !id || typeof updated_at !== 'string' || !STAMP.test(updated_at)) continue;
      if (deleted !== 0 && deleted !== 1) continue;
      const row: Row = { id, updated_at, deleted };
      for (const c of COLUMNS[table] as readonly string[]) {
        const v = (r as Record<string, unknown>)[c];
        if (isPrimitive(v)) row[c] = v;
      }
      clean.push(row);
    }
    out[table] = clean;
  }
  return out;
}

export interface MergeResult {
  /** local ∪ remote after last-writer-wins. */
  merged: Tables;
  /** Only the remote rows that won (to write into the database). */
  changes: Tables;
  count: number;
  /** Highest remote stamp seen, for clock.receive(). */
  maxStamp: string | null;
}

/** Row-by-row last-writer-wins: remote wins iff it is newer or missing locally. `remote` must be normalized. */
export function merge(local: Tables, remote: Tables): MergeResult {
  const merged: Tables = {};
  const changes: Tables = {};
  let count = 0;
  let maxStamp: string | null = null;
  for (const table of TABLES) {
    const rows = local[table] ?? [];
    const byId = new Map(rows.map((r, i) => [r.id, i]));
    const out = rows.slice();
    const won: Row[] = [];
    for (const r of remote[table] ?? []) {
      if (!maxStamp || r.updated_at > maxStamp) maxStamp = r.updated_at;
      const i = byId.get(r.id);
      if (i === undefined) {
        byId.set(r.id, out.push(r) - 1);
        won.push(r);
      } else if (r.updated_at > out[i].updated_at) {
        out[i] = { ...out[i], ...r };
        won.push(r);
      }
    }
    merged[table] = out;
    if (won.length) changes[table] = won;
    count += won.length;
  }
  return { merged, changes, count, maxStamp };
}
