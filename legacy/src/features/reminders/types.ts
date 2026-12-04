export const BEFORE_OPTIONS = [0, 5, 10, 15, 30] as const;

/** Device-local reminder preferences. `before` = minutes ahead of class (0 = off). */
export interface Prefs {
  before: (typeof BEFORE_OPTIONS)[number];
  checkIn: boolean;
}

export const DEFAULT_PREFS: Prefs = { before: 10, checkIn: true };

export type Kind = 'before' | 'checkin' | 'test';

/** Payload carried by every notification (survives the OS round trip, so no DB lookup is needed to act on it). */
export interface NotifData {
  lb: 1; // marks notifications scheduled by this feature
  kind: Kind;
  key: string; // occurrence key
  date: string;
  url: string;
  sig: string; // fireAt|title|body: lets the scheduler skip unchanged notifications
  slotId?: string;
  eventId?: string;
  studentId?: string;
  groupId?: string;
  startTime?: string;
  durationMin: number;
}

export interface Planned {
  id: string; // deterministic: `${kind}:${occurrence key}`
  kind: Exclude<Kind, 'test'>;
  fireAt: number; // epoch ms
  title: string;
  body: string;
  data: NotifData;
}

export interface Permission {
  status: 'granted' | 'denied' | 'undetermined' | 'unsupported';
  canAskAgain: boolean;
}

export interface Response {
  action: 'open' | 'cancel';
  data: NotifData;
}

/** What differs per platform: OS notifications on native, timers + Notification API + in-app banner on web. */
export interface Backend {
  permission(): Promise<Permission>;
  /** Show the OS permission prompt. Call from a user gesture. */
  request(): Promise<Permission>;
  /** Make the OS (or the open tab) deliver exactly `plan`. Idempotent. */
  apply(plan: Planned[]): Promise<void>;
  /** Deliver a sample reminder in 5 seconds. */
  test(title: string, body: string): Promise<void>;
  /** Notification taps/actions, including one that cold-started the app. Returns unsubscribe. */
  listen(on: (r: Response) => void): () => void;
}
