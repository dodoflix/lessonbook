import type { TableName } from '../db/schema';

/** A raw table row: id, updated_at, deleted plus the table's columns. */
export type Row = { id: string; updated_at: string; deleted: number } & Record<string, string | number | null>;
export type Tables = Partial<Record<TableName, Row[]>>;

export interface Snapshot {
  format: 'lessonbook-sync';
  version: 1;
  schema: number;
  deviceId: string;
  deviceName: string;
  exportedAt: string;
  tables: Tables;
}

/** `version` changes whenever the file changes (etag, md5 or modified time). */
export interface RemoteFile {
  name: string;
  version: string;
}

/** A place that holds one `lessonbook-<deviceId>.json` per device. */
export interface SyncTarget {
  list(): Promise<RemoteFile[]>;
  read(name: string): Promise<string>;
  write(name: string, text: string): Promise<void>;
}

/** Failure the teacher can act on; `code` maps to a translated message and recovery hint. */
export type SyncErrorCode = 'offline' | 'server' | 'auth' | 'scope' | 'unknown';
export class SyncError extends Error {
  constructor(
    public code: SyncErrorCode,
    detail?: string,
  ) {
    super(detail ?? code);
  }
  /** Google access is gone or expired: the teacher has to sign in again. */
  get needsSignIn() {
    return this.code === 'auth' || this.code === 'scope';
  }
}

export const fileNameFor = (deviceId: string) => `lessonbook-${deviceId}.json`;
export const isSyncFileName = (name: string) => /^lessonbook-.+\.json$/.test(name);
