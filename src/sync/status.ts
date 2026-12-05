import { useSyncExternalStore } from 'react';

import type { SyncErrorCode } from './types';

export type SyncState = 'idle' | 'syncing' | 'error' | 'offline';

export interface SyncStatus {
  connected: boolean;
  state: SyncState;
  error: SyncErrorCode | null;
  /** Google access expired or was revoked: one tap on "Sign in again" fixes it. */
  needsSignIn: boolean;
  /** The Google token ran out: changes stay on the device and sync after the app is next opened (it renews quietly then). */
  pending: boolean;
  /** The page is leaving for Google (sign-in or silent renewal): show "Opening Google…", report no errors. */
  redirecting: boolean;
  /** epoch ms */
  lastSyncedAt: number | null;
  /** Files from other devices that could not be read in the last round. */
  skipped: number;
  account: string | null;
}

let status: SyncStatus = { connected: false, state: 'idle', error: null, needsSignIn: false, pending: false, redirecting: false, lastSyncedAt: null, skipped: 0, account: null };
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

/** Raw status for sync UI. Other slices use `useSyncStatus` from `@/sync`. */
export const useSyncState = () => useSyncExternalStore(subscribe, getSyncStatus, getSyncStatus);
