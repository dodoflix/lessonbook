/** Public sync API for other slices (onboarding, settings, shell). */
import { useT } from '@/i18n';

import { syncErrorText } from './messages';
import { useSyncState } from './status';

export { connectGoogle, disconnectGoogle, eraseDriveData, keepAndUpload, pauseSync, resumeSync, syncNow } from './manager';

export interface PublicSyncStatus {
  connected: boolean;
  state: 'idle' | 'syncing' | 'error' | 'offline';
  /** ISO timestamp of the last successful sync. */
  lastSyncedAt: string | null;
  /** Message in the teacher's language, or null. */
  error: string | null;
  /** The page is leaving for Google: show the connect button busy, not an error. */
  redirecting: boolean;
  /** Connected Google account email, when known. */
  account?: string;
}

export function useSyncStatus(): PublicSyncStatus {
  const t = useT();
  const s = useSyncState();
  return {
    connected: s.connected,
    state: s.state,
    lastSyncedAt: s.lastSyncedAt ? new Date(s.lastSyncedAt).toISOString() : null,
    error: s.error ? syncErrorText(t, s.error).message : null,
    redirecting: s.redirecting,
    account: s.account ?? undefined,
  };
}
