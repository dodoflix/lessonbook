/** Pure rules for telling the teacher that Drive needs them: the header dot, the Today notice and the launch prompt. */
import type { SyncStatus } from './status';

/** What the phone header shows: nothing for normal states (synced, local only, offline, pending), a dot for the rest. */
export type Indicator = 'reconnect' | 'paused' | 'error';

export function indicatorOf(s: Pick<SyncStatus, 'connected' | 'state' | 'error' | 'needsSignIn' | 'redirecting'>): Indicator | null {
  if (!s.connected || s.redirecting) return null;
  if (s.error === 'wiped') return 'paused'; // another device erased Drive: waiting for the teacher's decision in Settings
  if (s.needsSignIn) return 'reconnect';
  if (s.state === 'error') return 'error';
  return null;
}

export interface PromptContext {
  /** Drive is connected on this device (not disconnected on purpose). */
  connected: boolean;
  /** Google refused the silent renewal: only the teacher can continue. */
  needsReconnect: boolean;
  online: boolean;
  /** Onboarding, the /oauth return or another sheet is on screen. */
  busy: boolean;
  redirecting: boolean;
  /** Already shown, or dismissed with "Not now", in this launch. */
  promptedThisLaunch: boolean;
}

/** Offer to reconnect, at most once per launch, and only when it cannot get in the way. */
export const shouldPromptReconnect = (c: PromptContext) => c.connected && c.needsReconnect && c.online && !c.busy && !c.redirecting && !c.promptedThisLaunch;
