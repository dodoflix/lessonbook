import { router } from 'expo-router';

import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, ListRow, Section } from '@/ui/kit';

import { endTimeOf, type Occurrence } from './occurrences';

/** Student/group detail: the next sessions (loaded by the screen, so it appears in one piece) plus a Schedule lesson action. */
export function ScheduleSection({ owner, next }: { owner: { studentId: string } | { groupId: string }; next: Occurrence[] }) {
  const t = useT();
  const f = useFormat();
  const id = 'studentId' in owner ? owner.studentId : owner.groupId;
  return (
    <Section
      title={t('calendar.section.title')}
      icon="calendar"
      tint="calendar"
      action={<Button kind="ghost" icon="plus" label={t('calendar.section.add')} onPress={() => router.push({ pathname: '/session', params: { new: '1', ...('studentId' in owner ? { studentId: id } : { groupId: id }) } })} />}>
      {next.map((o) => (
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
