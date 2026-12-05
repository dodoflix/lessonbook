import { useSearchParams } from 'react-router';

import { useFirst } from '@/db/db';
import type { Lesson } from '@/db/schema';
import { today } from '@/domain/dates';
import { useOccurrence } from '@/features/calendar/occurrences';
import { ownerId, useOwners } from '@/features/capture/data';
import { type Draft, LogForm } from '@/features/capture/LogForm';
import { typedAmount } from '@/features/money/amount';
import { dateParam } from '@/features/capture/schedule';
import { defaultTime } from '@/features/capture/util';
import { useT } from '@/i18n';
import { closeModal } from '@/nav';
import { Sheet, Text } from '@/ui/kit';

/**
 * Log / plan sheet. Params: studentId | groupId (preselect), lessonId (edit), date, time (prefill; a future
 * date/time plans a session instead of logging), and `eventKey` (+ `date` it is shown on) to complete a
 * scheduled session: owner, date, time and duration come from the session and the lesson is saved with
 * `event_key`. `status` preselects no_show / cancelled.
 */
export function Log() {
  const t = useT();
  const [q] = useSearchParams();
  const p = (k: string) => q.get(k) ?? undefined;
  const owners = useOwners();
  const occ = useOccurrence(p('eventKey'), p('date'));
  const lesson = useFirst<Lesson>('SELECT * FROM lessons WHERE id = ? AND deleted = 0', [p('lessonId') ?? '']);
  if (!owners || lesson === undefined || occ === undefined) return null;
  if ((p('lessonId') && !lesson) || (p('eventKey') && !occ)) {
    return (
      <Sheet title={t(p('lessonId') ? 'capture.log.titleEdit' : 'capture.log.titleNew')} onClose={closeModal}>
        <Text>{t(p('lessonId') ? 'capture.log.notFound' : 'calendar.session.gone')}</Text>
      </Sheet>
    );
  }

  const id = lesson ? ownerId(lesson) : occ ? (occ.studentId ?? occ.groupId) : (p('studentId') ?? p('groupId'));
  const status = p('status');
  const date = lesson?.date ?? occ?.date ?? dateParam(p('date'));
  const init: Draft = {
    owner: owners.find((o) => o.id === id) ?? null,
    date,
    time: lesson?.start_time ?? occ?.startTime ?? p('time') ?? (date > today() ? defaultTime() : ''),
    duration: lesson?.duration_min ?? occ?.durationMin ?? null,
    count: lesson?.lesson_count ?? null,
    topic: lesson?.topic ?? '',
    notes: lesson?.notes ?? '',
    homework: lesson?.homework ?? '',
    status: lesson?.status ?? (status === 'no_show' || status === 'cancelled' ? status : 'done'),
    billable: lesson ? lesson.billable === 1 : true,
    rate: lesson ? typedAmount(lesson.rate_cents) : null,
    att: {},
  };
  return <LogForm key={lesson?.id ?? 'new'} init={init} lesson={lesson ?? undefined} eventKey={occ?.key} />;
}
