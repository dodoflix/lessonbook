import { useLocalSearchParams } from 'expo-router';

import { useFirst } from '@/db/db';
import type { Lesson } from '@/db/schema';
import { useOccurrence } from '@/features/calendar/occurrences';
import { type Draft, LogForm } from '@/features/capture/LogForm';
import { ownerId, useOwners } from '@/features/capture/data';
import { dateParam } from '@/features/capture/schedule';
import { closeSheet } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Sheet, Text } from '@/ui/kit';

/**
 * Quick-log sheet. Params: studentId | groupId (preselect), lessonId (edit), date, and
 * `eventKey` (+ `date` it is shown on) to complete a scheduled session: owner, date, time and duration
 * come from the session and the lesson is saved with `event_key`. `status` preselects no_show / cancelled.
 */
export default function Log() {
  const t = useT();
  const p = useLocalSearchParams<{ studentId?: string; groupId?: string; eventKey?: string; lessonId?: string; date?: string; status?: string }>();
  const owners = useOwners();
  const occ = useOccurrence(p.eventKey, p.date);
  const lesson = useFirst<Lesson>('SELECT * FROM lessons WHERE id = ? AND deleted = 0', [p.lessonId ?? '']);
  if (!owners || lesson === undefined || occ === undefined) return null;
  if ((p.lessonId && !lesson) || (p.eventKey && !occ)) {
    return (
      <Sheet title={t(lesson ? 'capture.log.titleEdit' : 'capture.log.titleNew')} onClose={closeSheet}>
        <Text>{t(p.lessonId ? 'capture.log.notFound' : 'calendar.session.gone')}</Text>
      </Sheet>
    );
  }

  const id = lesson ? ownerId(lesson) : occ ? (occ.studentId ?? occ.groupId) : (p.studentId ?? p.groupId);
  const init: Draft = {
    owner: owners.find((o) => o.id === id) ?? null,
    date: lesson?.date ?? occ?.date ?? dateParam(p.date),
    time: lesson?.start_time ?? occ?.startTime ?? '',
    duration: lesson?.duration_min ?? occ?.durationMin ?? null,
    count: lesson?.lesson_count ?? null,
    topic: lesson?.topic ?? '',
    notes: lesson?.notes ?? '',
    homework: lesson?.homework ?? '',
    status: lesson?.status ?? (p.status === 'no_show' || p.status === 'cancelled' ? p.status : 'done'),
    billable: lesson ? lesson.billable === 1 : true,
    rate: lesson ? String(lesson.rate_cents / 100) : null,
    att: {},
  };
  return <LogForm key={lesson?.id ?? 'new'} init={init} lesson={lesson ?? undefined} eventKey={occ?.key} />;
}
