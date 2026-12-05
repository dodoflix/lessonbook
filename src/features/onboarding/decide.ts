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

/** The steps, in order. Sync comes first: nothing synced is written before it, so a restored account is never overwritten (see `isRestored`). */
export const [WELCOME, SYNC, YOU, BILLING, PAY, PRIVACY, REMINDERS, STUDENTS, FINISH] = [0, 1, 2, 3, 4, 5, 6, 7, 8] as const;
export const STEPS = FINISH + 1;

/** Which frame controls a step shows: no Back or Skip on the first and last step; no Skip once Google is connected (nothing left to skip past). */
export function chrome(step: number, o: { connected: boolean }) {
  const between = step > WELCOME && step < FINISH;
  return { back: between, skip: between && !(step === SYNC && o.connected) };
}
