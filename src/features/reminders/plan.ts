import type { Occurrence } from '@/features/calendar/occurrences';

import { type NotifData, type Planned, type Prefs } from './types';

/** How far ahead notifications are scheduled; the window rolls forward on every sync. */
export const WINDOW_DAYS = 7;
/** iOS keeps at most 64 pending local notifications; leave room for the test reminder. */
export const MAX_PENDING = 60;

const MIN = 60_000;

export interface PlanContext {
  t: (key: string, vars?: Record<string, string | number>) => string;
  time: (hhmm: string) => string;
  /** Student/group name, or null when the owner no longer exists (no reminder then). */
  name: (o: Occurrence) => string | null;
  /** Topic of the owner's latest lesson. */
  topic: (o: Occurrence) => string | null;
}

const localMs = (date: string, hhmm: string) => {
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, h, min).getTime();
};

const clip = (s: string, n = 80) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

/**
 * Notifications to hold at the OS for the next WINDOW_DAYS: a reminder `prefs.before` minutes before
 * each scheduled session and a check-in when it ends. Cancelled and already-logged sessions get none;
 * past fire times are dropped; the nearest MAX_PENDING win.
 */
export function planReminders(occurrences: Occurrence[], prefs: Prefs, now: number, ctx: PlanContext): Planned[] {
  const horizon = now + WINDOW_DAYS * 24 * 60 * MIN;
  const out = new Map<string, Planned>();

  for (const o of occurrences) {
    if (o.status !== 'scheduled' || o.lessonId || !o.startTime) continue;
    const name = ctx.name(o);
    if (!name) continue;
    const start = localMs(o.date, o.startTime);

    const add = (kind: Planned['kind'], fireAt: number, title: string, body: string, url: string) => {
      if (fireAt <= now || fireAt > horizon) return;
      const data: NotifData = {
        lb: 1,
        kind,
        key: o.key,
        date: o.date,
        url,
        sig: `${fireAt}|${title}|${body}`,
        slotId: o.slotId ?? undefined,
        eventId: o.eventId ?? undefined,
        studentId: o.studentId ?? undefined,
        groupId: o.groupId ?? undefined,
        startTime: o.startTime ?? undefined,
        durationMin: o.durationMin,
      };
      const id = `${kind}:${o.key}`;
      out.set(id, { id, kind, fireAt, title, body, data });
    };

    if (prefs.before) {
      const time = ctx.time(o.startTime);
      const topic = ctx.topic(o);
      add(
        'before',
        start - prefs.before * MIN,
        ctx.t('reminders.before.title', { name, minutes: prefs.before }),
        topic ? ctx.t('reminders.before.bodyTopic', { time, topic: clip(topic) }) : ctx.t('reminders.before.body', { time }),
        '/calendar',
      );
    }
    if (prefs.checkIn) {
      add(
        'checkin',
        start + o.durationMin * MIN,
        ctx.t('reminders.checkin.title', { name }),
        ctx.t('reminders.checkin.body'),
        `/log?eventKey=${encodeURIComponent(o.key)}&date=${o.date}`, // date: one-off keys aren't dates; tapped tomorrow it must still resolve
      );
    }
  }

  return [...out.values()].sort((a, b) => a.fireAt - b.fireAt || a.id.localeCompare(b.id)).slice(0, MAX_PENDING);
}
