import { router } from 'expo-router';

import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, ListRow, Section, Text } from '@/ui/kit';
import { useTheme } from '@/ui/theme';

import { endTimeOf, useUpcoming } from './occurrences';

/** Student/group detail: the next sessions plus a Schedule lesson action. */
export function ScheduleSection({ owner }: { owner: { studentId: string } | { groupId: string } }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const id = 'studentId' in owner ? owner.studentId : owner.groupId;
  const next = useUpcoming(id, 3);
  return (
    <Section
      title={t('calendar.section.title')}
      icon="calendar"
      tint="calendar"
      action={<Button kind="ghost" icon="plus" label={t('calendar.section.add')} onPress={() => router.push({ pathname: '/session', params: { new: '1', ...('studentId' in owner ? { studentId: id } : { groupId: id }) } })} />}>
      {next && !next.length ? <Text color={c.muted}>{t('calendar.section.empty')}</Text> : null}
      {(next ?? []).map((o) => (
        <ListRow
          key={o.key}
          title={f.relativeDay(o.date)}
          subtitle={o.startTime ? `${f.time(o.startTime)} – ${f.time(endTimeOf(o.startTime, o.durationMin))} · ${f.duration(o.durationMin)}` : f.duration(o.durationMin)}
          onPress={() => router.push({ pathname: '/session', params: { key: o.key, date: o.date } })}
          chevron
        />
      ))}
    </Section>
  );
}
