import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { subscribe } from '@/db/db';
import { addDays, fromISODate, isoWeekday, startOfWeek, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, useOwners } from '@/features/capture/data';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { SettingsLink } from '@/shell/SettingsLink';
import { Agenda, AgendaDay, Button, Chip, DayStrip, EmptyState, Fill, IconButton, Loading, Row, Screen, scrollToAgendaDay, Segmented, Stack, useLayout } from '@/ui/kit';

import { restoreOccurrence } from './actions';
import { openComplete, openItem, openLogAt } from './open';
import { findConflicts, isAdHoc, loadCalendar, type Occurrence, occurrenceState } from './occurrences';
import { exportIcs } from './share';
import { OccurrenceCard } from './ui';
import { useNow } from './useNow';
import { WeekGrid } from './WeekGrid';

type View_ = 'week' | 'agenda';

/** Live sessions of the week starting at `start`. Keeps returning the previous week until the new one has loaded. */
function useWeek(start: string) {
  const [loaded, setLoaded] = useState<{ start: string; items: Occurrence[] }>();
  useEffect(() => {
    let alive = true;
    const go = () =>
      loadCalendar(start, addDays(start, 6)).then(
        ({ items }) => alive && setLoaded({ start, items }),
        (e) => e.message !== 'Database closed' && console.error('useWeek', e),
      );
    void go();
    const off = subscribe(go);
    return () => {
      alive = false;
      off();
    };
  }, [start]);
  return loaded;
}

export function CalendarScreen() {
  const t = useT();
  const f = useFormat();
  const { wide } = useLayout();
  const owners = useOwners();
  const now = useNow();
  const [anchor, setAnchor] = useState(today());
  const [picked, setPicked] = useState<View_ | null>(null);
  const pending = useRef<string | null>(today());
  const view: View_ = wide ? (picked ?? 'week') : 'agenda';
  const weekStart = startOfWeek(anchor);
  // The week on screen is the last one fully loaded: switching weeks swaps days and sessions together (no spinner, no half-filled week).
  const loaded = useWeek(weekStart);
  const shownStart = loaded?.start ?? weekStart;
  const all = loaded?.items;
  const days = Array.from({ length: 7 }, (_, i) => addDays(shownStart, i));

  // Land on the requested day once the agenda for its week is on screen (a new week starts at its first day).
  // The request is spent either way: it must not fire later, when the user switches to Agenda or the first student arrives.
  useLayoutEffect(() => {
    if (!owners || !loaded || loaded.start !== weekStart) return;
    if (view === 'agenda' && owners.length && pending.current) scrollToAgendaDay(pending.current, false);
    pending.current = null;
  }, [owners, loaded, view, weekStart]);

  const go = (date: string, target = date) => {
    setAnchor(date);
    if (startOfWeek(date) === weekStart) {
      if (owners?.length) scrollToAgendaDay(target);
    }
    else pending.current = target;
  };

  const byOwner = new Map<string, Owner>((owners ?? []).map((o) => [o.id, o]));
  const items = (all ?? []).filter((o) => byOwner.has((o.studentId ?? o.groupId)!));
  // Ad hoc lessons are history, not plans: they never clash with the schedule.
  const conflicts = findConflicts(items.filter((o) => !isAdHoc(o)));
  const owner = (o: Occurrence) => byOwner.get((o.studentId ?? o.groupId)!)!;

  return (
    <Screen
      title={t('calendar.title')}
      subtitle={f.month(anchor)}
      section="calendar"
      scroll={false}
      width="dashboard"
      actions={
        <>
          <IconButton icon="download" label={t('calendar.export')} onClick={() => void exportIcs()} />
          <SettingsLink />
        </>
      }>
      <Stack gap="md" padY="sm">
        <Row gap="sm">
          <IconButton icon="chevron-left" label={t('calendar.prevWeek')} onClick={() => go(addDays(anchor, -7), addDays(weekStart, -7))} />
          <Chip label={t('common.days.today')} selected={anchor === today()} onClick={() => go(today())} />
          <IconButton icon="chevron-right" label={t('calendar.nextWeek')} onClick={() => go(addDays(anchor, 7), addDays(weekStart, 7))} />
          <Fill />
          {wide ? (
            <Segmented<View_>
              compact
              aria-label={t('calendar.title')}
              value={view}
              onChange={setPicked}
              options={[
                { value: 'week', label: t('calendar.view.week') },
                { value: 'agenda', label: t('calendar.view.agenda') },
              ]}
            />
          ) : null}
        </Row>
        {view === 'agenda' && owners?.length !== 0 ? ( // while the owners load the strip is already there (no shift); with none there is nothing to pick
          <DayStrip
            selected={anchor}
            onSelect={(d) => go(d)}
            days={days.map((d) => {
              const mine = items.filter((o) => o.date === d && occurrenceState(o, now.date, now.time) !== 'cancelled'); // a session cancelled by its logged lesson is as gone as a cancelled one
              return {
                date: d,
                weekday: f.weekday(isoWeekday(d), 'short'),
                dayOfMonth: fromISODate(d).getDate(),
                today: d === today(),
                dots: mine.map((o) => owner(o).color),
                description: `${f.relativeDay(d)}, ${t('calendar.sessionCount', { count: mine.length })}`,
              };
            })}
          />
        ) : null}
      </Stack>

      {!owners || !all ? (
        <Loading />
      ) : owners.length === 0 ? (
        <EmptyState
          icon="calendar"
          title={t('calendar.empty.title')}
          body={t('calendar.empty.body')}
          tint="calendar"
          action={<Button kind="primary" icon="user-plus" label={t('capture.today.addStudent')} onClick={() => openModal('/student-form')} />}
        />
      ) : view === 'week' ? (
        <WeekGrid days={days} items={items} conflicts={conflicts} owners={byOwner} now={now} />
      ) : (
        <Agenda>
          {days.map((d, di) => (
            <AgendaDay key={d} date={d} heading={f.relativeDay(d)} today={d === today()} addLabel={t('calendar.addOn', { date: f.relativeDay(d) })} onAdd={() => openLogAt(d)}>
              {items
                .filter((o) => o.date === d)
                .map((o, i) => (
                  <OccurrenceCard
                    key={o.key}
                    occ={o}
                    owner={owner(o)}
                    now={now}
                    conflict={conflicts.has(o.key)}
                    index={di + i}
                    onOpen={() => openItem(o)}
                    onComplete={() => openComplete(o)}
                    onRestore={() => void restoreOccurrence(o)}
                  />
                ))}
            </AgendaDay>
          ))}
        </Agenda>
      )}
    </Screen>
  );
}
