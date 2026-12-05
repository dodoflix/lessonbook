import { addDays, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { endTimeOf, type Occurrence } from '@/features/calendar/occurrences';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Button, ListRow, Section } from '@/ui/kit';

/** Next sessions (loaded by the page, so it appears in one piece) plus a Schedule lesson action. */
export function ScheduleSection({ owner, next }: { owner: { studentId: string } | { groupId: string }; next: Occurrence[] }) {
  const t = useT();
  const f = useFormat();
  const q = new URLSearchParams({ ...owner, date: addDays(today(), 1) }); // tomorrow: a future date plans instead of logging
  return (
    <Section title={t('calendar.section.title')} icon="calendar" action={<Button kind="ghost" icon="plus" label={next.length ? t('calendar.section.add') : t('people.lifecycle.addSchedule')} onClick={() => openModal(`/log?${q}`)} />}>
      {next.map((o) => (
        <ListRow
          key={o.key}
          title={f.relativeDay(o.date)}
          subtitle={o.startTime ? `${f.time(o.startTime)} – ${f.time(endTimeOf(o.startTime, o.durationMin))} · ${f.duration(o.durationMin)}` : f.duration(o.durationMin)}
          onClick={() => openModal(`/session?${new URLSearchParams({ key: o.key, date: o.date })}`)}
          chevron
        />
      ))}
    </Section>
  );
}
