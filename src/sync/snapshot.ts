import { MIGRATIONS } from '../db/schema';
import { normalizeTables } from './merge';
import type { Snapshot, Tables } from './types';

export function buildSnapshot(tables: Tables, deviceId: string, deviceName: string, exportedAt: string): Snapshot {
  return { format: 'lessonbook-sync', version: 1, schema: MIGRATIONS.length, deviceId, deviceName, exportedAt, tables };
}

/** Parse a snapshot file; throws when it is not a (complete) Lessonbook snapshot. */
export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text);
  if (raw?.format !== 'lessonbook-sync' || raw.version !== 1) throw new Error('not a Lessonbook snapshot');
  return {
    format: 'lessonbook-sync',
    version: 1,
    schema: Number(raw.schema) || 0,
    deviceId: String(raw.deviceId ?? ''),
    deviceName: String(raw.deviceName ?? ''),
    exportedAt: String(raw.exportedAt ?? ''),
    tables: normalizeTables(raw.tables),
  };
}
