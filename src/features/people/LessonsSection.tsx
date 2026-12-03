import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import type { AttendanceStatus, HomeworkStatus, Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, ListRow, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { effectiveAttendance } from './logic';
import { Badge } from './ui';

const SHOWN = 8;

/** Newest-first lesson timeline; tap a lesson to edit it in the logger. */
export function LessonsSection({ lessons }: { lessons: (Lesson & { att?: AttendanceStatus | null })[] }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const [all, setAll] = useState(false);
  const rows = all ? lessons : lessons.slice(0, SHOWN);

  const hw = (s: HomeworkStatus) => ({ done: t('people.lessons.hwDone'), partial: t('people.lessons.hwPartial'), missed: t('people.lessons.hwMissed') })[s];
  const tone = (s: HomeworkStatus) => ({ done: 'success', partial: 'warning', missed: 'danger' } as const)[s];

  return (
    <Section title={t('people.lessons.title')} icon="book-open" tint="students">
      {lessons.length ? null : <Text color={c.muted}>{t('people.lessons.empty')}</Text>}
      {rows.map((l, i) => {
        const att = effectiveAttendance(l);
        return (
          <ListRow
            key={l.id}
            index={i}
            title={l.topic || t('people.lessons.noTopic')}
            subtitle={`${f.relativeDay(l.date)} · ${f.duration(l.duration_min)}`}
            onPress={() => router.push({ pathname: '/log', params: { lessonId: l.id } })}
            trailing={
              <View style={{ flexDirection: 'row', gap: space.xs, flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: 160 }}>
                {l.status === 'cancelled' ? <Badge label={t('people.lessons.cancelled')} /> : null}
                {l.status === 'no_show' ? <Badge label={t('people.lessons.noShow')} tone="danger" /> : null}
                {l.status !== 'no_show' && att === 'absent' ? <Badge label={t('people.lessons.absent')} tone="danger" /> : null}
                {att === 'late' ? <Badge label={t('people.lessons.late')} tone="warning" /> : null}
                {att === 'excused' ? <Badge label={t('people.lessons.excused')} /> : null}
                {l.homework_status ? <Badge label={hw(l.homework_status)} tone={tone(l.homework_status)} /> : null}
              </View>
            }
          />
        );
      })}
      {!all && lessons.length > SHOWN ? <Button kind="ghost" label={t('people.lessons.showAll', { count: lessons.length })} onPress={() => setAll(true)} /> : null}
    </Section>
  );
}
