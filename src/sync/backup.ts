import { today } from '@/domain/dates';

import { merge } from './merge';
import { buildSnapshot, parseSnapshot } from './snapshot';
import { dbStore } from './store';
import type { Snapshot } from './types';

/** Everything on this device as one snapshot file (same format sync uses), downloaded by the browser. */
export async function exportBackup(): Promise<void> {
  const store = dbStore();
  const text = JSON.stringify(buildSnapshot(await store.readAll(), store.deviceId, store.deviceName, new Date().toISOString()));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = `lessonbook-backup-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export interface RestorePreview {
  snapshot: Snapshot;
  /** Records that would be added or updated here. */
  count: number;
}

/** Work out what merging a picked backup file (from an `<input type=file>`) would change. Throws when it is not a backup. */
export async function previewBackup(file: File): Promise<RestorePreview> {
  const snapshot = parseSnapshot(await file.text());
  return { snapshot, count: merge(await dbStore().readAll(), snapshot.tables).count };
}

/** Merge the backup in. Never overwrites newer data on this device. Returns the number of records changed. */
export async function restoreBackup({ snapshot }: RestorePreview): Promise<number> {
  const store = dbStore();
  const r = merge(await store.readAll(), snapshot.tables);
  if (r.count) await store.apply(r.changes, r.maxStamp);
  return r.count;
}
