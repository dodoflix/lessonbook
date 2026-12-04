import { router } from 'expo-router';

import { first } from '@/db/db';
import { cancelOccurrence as cancelInCalendar } from '@/features/calendar/actions';

import type { NotifData, Response } from './types';

/** Mark the notified occurrence cancelled (no-op once a lesson has been logged for it). */
export async function cancelOccurrence(d: NotifData) {
  if (await first('SELECT 1 FROM lessons WHERE event_key = ? AND deleted = 0', [d.key])) return;
  await cancelInCalendar({
    key: d.key,
    slotId: d.slotId ?? null,
    eventId: d.eventId ?? null,
    date: d.date,
    startTime: d.startTime ?? null,
    durationMin: d.durationMin,
    studentId: d.studentId ?? null,
    groupId: d.groupId ?? null,
    status: 'scheduled',
    lessonId: null,
    lesson: null,
  });
}

/** A tap or action on a reminder: open its screen, or cancel the occurrence in the background. */
export function respond(r: Response) {
  if (r.action === 'cancel') void cancelOccurrence(r.data);
  else router.push(r.data.url as never);
}
