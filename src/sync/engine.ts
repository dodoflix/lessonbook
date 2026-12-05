import { merge } from './merge';
import { buildSnapshot, parseSnapshot } from './snapshot';
import { fileNameFor, isSyncFileName, type SyncTarget, type Tables, WIPE_MARKER } from './types';
import { isWiped, parseWipeMarker, type WipeMarker } from './wipe';

/** What the engine needs from the database (db-backed in store.ts, in-memory in tests). */
export interface Store {
  deviceId: string;
  deviceName: string;
  readAll(): Promise<Tables>;
  /** Write won rows raw (no re-stamping), fold maxStamp into the clock, notify once. */
  apply(changes: Tables, maxStamp: string | null): Promise<void>;
  getMeta(key: string): Promise<string | null>;
  setMeta(key: string, value: string | null): Promise<void>;
}

export interface SyncResult {
  /** Rows taken from other devices. */
  merged: number;
  /** Files that were unreadable this round (corrupt, partial, newer format). */
  skipped: number;
  wrote: boolean;
  /** Another device erased the Drive data after this device last synced: nothing was merged or written, syncing waits for the teacher. */
  wiped?: WipeMarker;
}

// FNV-1a: cheap content fingerprint so an unchanged snapshot is not rewritten (cloud clients re-upload on every write).
function fingerprint(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193) >>> 0;
  return `${s.length}:${h.toString(36)}`;
}

/** One sync round: read the other devices' snapshots, merge them, then write our own. */
export async function syncRound(target: SyncTarget, store: Store, now = () => new Date().toISOString()): Promise<SyncResult> {
  const own = fileNameFor(store.deviceId);
  let local = await store.readAll();
  const listed = await target.list();
  const files = listed.filter((f) => isSyncFileName(f.name));
  const seen: Record<string, string> = JSON.parse((await store.getMeta('sync_seen')) ?? '{}');
  const nextSeen = { ...seen };

  // An erase marker newer than our last sync stops everything: merging or uploading now would bring the erased data back. One that
  // is not newer can never become newer (the last sync only moves forward), so it is read once per version.
  const marker = listed.find((f) => f.name === WIPE_MARKER);
  if (marker && seen[marker.name] !== marker.version) {
    const wipe = parseWipeMarker(await target.read(marker.name));
    if (wipe && isWiped(wipe, Number(await store.getMeta('sync_last')) || 0, store.deviceId)) return { merged: 0, skipped: 0, wrote: false, wiped: wipe };
    if (wipe) nextSeen[marker.name] = marker.version;
  }

  const changes: Tables = {};
  let merged = 0;
  let skipped = 0;
  let maxStamp: string | null = null;
  for (const f of files) {
    if (f.name === own || seen[f.name] === f.version) continue;
    try {
      const snap = parseSnapshot(await target.read(f.name));
      const r = merge(local, snap.tables);
      local = r.merged;
      merged += r.count;
      if (r.maxStamp && (!maxStamp || r.maxStamp > maxStamp)) maxStamp = r.maxStamp;
      for (const [table, rows] of Object.entries(r.changes)) (changes[table as keyof Tables] ??= []).push(...rows);
      nextSeen[f.name] = f.version;
    } catch {
      skipped++; // a partial upload or a newer app's file must not block the others
    }
  }
  if (merged) await store.apply(changes, maxStamp);
  await store.setMeta('sync_seen', JSON.stringify(nextSeen));

  // Canonical order so the fingerprint only changes when the data does.
  for (const rows of Object.values(local)) rows.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const body = JSON.stringify(local);
  const print = fingerprint(body);
  const exists = files.some((f) => f.name === own);
  const wrote = !exists || (await store.getMeta('sync_own_print')) !== print;
  if (wrote) {
    await target.write(own, JSON.stringify(buildSnapshot(local, store.deviceId, store.deviceName, now())));
    await store.setMeta('sync_own_print', print);
  }
  return { merged, skipped, wrote };
}
