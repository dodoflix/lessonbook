export interface LocalCounts {
  students: number;
  groups: number;
  lessons: number;
  settings: number;
}

/**
 * After connecting Google and finishing the first sync round: did the account already have data?
 * Nothing is saved before this point (Welcome and Sync write no synced rows), so any row present
 * locally can only have been restored from Drive. Restored → skip setup so we never overwrite
 * the teacher's real settings with fresh ones or re-add students that already exist.
 */
export const isRestored = (n: LocalCounts) => n.students + n.groups + n.lessons + n.settings > 0;

/** The first sync round has finished one way or another (done, failed, or offline). */
export const syncSettled = (s: { connected: boolean; state: 'idle' | 'syncing' | 'error' | 'offline'; lastSyncedAt: string | null }) =>
  s.connected && (s.state === 'error' || s.state === 'offline' || (s.state === 'idle' && s.lastSyncedAt !== null));
