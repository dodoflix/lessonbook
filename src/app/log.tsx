import { useLocalSearchParams } from 'expo-router';

import { useFirst } from '@/db/db';
import type { Lesson, Slot } from '@/db/schema';
import { type Draft, LogForm } from '@/features/capture/LogForm';
import { ownerId, useOwners } from '@/features/capture/data';
import { dateParam } from '@/features/capture/schedule';
import { closeSheet } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Sheet, Text } from '@/ui/kit';

/** Quick-log sheet. Params: studentId | groupId | slotId (prefill) | lessonId (edit) | date. */
export default function Log() {
  const t = useT();
  const p = useLocalSearchParams<{ studentId?: string; groupId?: string; slotId?: string; lessonId?: string; date?: string }>();
  const owners = useOwners();
  const lesson = useFirst<Lesson>('SELECT * FROM lessons WHERE id = ? AND deleted = 0', [p.lessonId ?? '']);
  const slot = useFirst<Slot>('SELECT * FROM slots WHERE id = ? AND deleted = 0', [p.slotId ?? '']);
  if (!owners || lesson === undefined || slot === undefined) return null;
  if (p.lessonId && !lesson) {
    return (
      <Sheet title={t('capture.log.titleEdit')} onClose={closeSheet}>
        <Text>{t('capture.log.notFound')}</Text>
      </Sheet>
    );
  }

  const source = lesson ?? slot;
  const id = source ? ownerId(source) : (p.studentId ?? p.groupId);
  const init: Draft = {
    owner: owners.find((o) => o.id === id) ?? null,
    date: lesson?.date ?? dateParam(p.date),
    time: lesson?.start_time ?? slot?.start_time ?? '',
    duration: lesson?.duration_min ?? slot?.duration_min ?? null,
    topic: lesson?.topic ?? '',
    notes: lesson?.notes ?? '',
    homework: lesson?.homework ?? '',
    status: lesson?.status ?? 'done',
    billable: lesson ? lesson.billable === 1 : true,
    rate: lesson ? String(lesson.rate_cents / 100) : null,
    att: {},
  };
  return <LogForm key={lesson?.id ?? 'new'} init={init} lesson={lesson ?? undefined} />;
}
