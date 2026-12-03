import { useSyncExternalStore } from 'react';

import type { SyncErrorCode } from './types';

export type SyncKind = 'none' | 'folder' | 'gdrive' | 'webdav';
/** `reconnect` = needs one tap from the teacher (re-grant folder, sign in to Google again). */
export type SyncState = 'idle' | 'syncing' | 'error' | 'reconnect';

export interface SyncStatus {
  kind: SyncKind;
  /** Folder name or server host; Google Drive has none. */
  detail: string;
  state: SyncState;
  lastSyncedAt: number | null;
  error: SyncErrorCode | null;
  /** Files from other devices that could not be read in the last round. */
  skipped: number;
}

let status: SyncStatus = { kind: 'none', detail: '', state: 'idle', lastSyncedAt: null, error: null, skipped: 0 };
const listeners = new Set<() => void>();

export const getSyncStatus = () => status;

export function setSyncStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useSyncStatus = () => useSyncExternalStore(subscribe, getSyncStatus, getSyncStatus);
