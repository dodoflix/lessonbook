import { fromISODate, isoWeekday } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { useT } from '@/i18n';
import { TimeGrid, type TimeGridDay, type TimeGridEvent } from '@/ui/kit';

import { openItem, openLogAt } from './open';
import { endTimeOf, hhmm, minutes, type Occurrence, occurrenceState } from './occurrences';
import type { Now } from './ui';

/** The week's sessions on the time grid; an empty spot schedules at that time. */
export function WeekGrid({ days, items, conflicts, owners, now }: { days: string[]; items: Occurrence[]; conflicts: Set<string>; owners: Map<string, Owner>; now: Now }) {
  const t = useT();
  const f = useFormat();
  const timed = items.filter((o) => o.startTime);
  const startHour = Math.min(8, ...timed.map((o) => Math.floor(minutes(o.startTime!) / 60)));
  const endHour = Math.min(24, Math.max(18, ...timed.map((o) => Math.ceil((minutes(o.startTime!) + o.durationMin) / 60))));
  const nowMin = minutes(now.time);

  // Open near the current time, or at the earliest of today's sessions still waiting for check-in; another week, at its earliest session.
  const waiting = timed.filter((o) => o.date === now.date && ['now', 'checkin'].includes(occurrenceState(o, now.date, now.time))).map((o) => minutes(o.startTime!));
  const focusMinutes = days.includes(now.date) ? Math.min(nowMin, ...waiting) : timed.length ? Math.min(...timed.map((o) => minutes(o.startTime!))) : 8 * 60;

  const gridDays: TimeGridDay[] = days.map((d) => ({ date: d, weekday: f.weekday(isoWeekday(d), 'short'), dayOfMonth: fromISODate(d).getDate(), addLabel: t('calendar.addOn', { date: f.relativeDay(d) }) }));
  const events: TimeGridEvent[] = items.map((o) => {
    const owner = owners.get((o.studentId ?? o.groupId)!)!;
    const state = occurrenceState(o, now.date, now.time);
    const stateLabel = t(`calendar.state.${state}`);
    const base = { key: o.key, day: o.date, color: owner.color, title: owner.name, state: state === 'done' ? ('done' as const) : state === 'cancelled' ? ('cancelled' as const) : ('upcoming' as const) };
    if (!o.startTime) return { ...base, startMinutes: null, endMinutes: null, description: [f.duration(o.durationMin), stateLabel].join(', ') };
    const start = minutes(o.startTime);
    const range = `${f.time(o.startTime)}–${f.time(endTimeOf(o.startTime, o.durationMin))}`;
    const conflict = conflicts.has(o.key);
    return { ...base, startMinutes: start, endMinutes: start + o.durationMin, subtitle: [f.time(o.startTime), owner.archived && t('people.archived')].filter(Boolean).join(' · '), conflict, description: [range, stateLabel, conflict && t('calendar.conflict.badge')].filter(Boolean).join(', ') };
  });
  const byKey = new Map(items.map((o) => [o.key, o]));

  return (
    <TimeGrid
      days={gridDays}
      events={events}
      startHour={startHour}
      endHour={endHour}
      now={{ date: now.date, minutes: nowMin }}
      focusMinutes={focusMinutes}
      hourLabel={(h) => f.time(hhmm(h * 60))}
      onOpen={(key) => openItem(byKey.get(key)!)}
      onAdd={(day, min) => openLogAt(day, hhmm(min))}
    />
  );
}
