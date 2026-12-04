import { useEffect, useLayoutEffect, useRef, useState } from 'react';

import { subscribe } from '@/db/db';
import { addDays, fromISODate, isoWeekday, startOfWeek, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, useOwners } from '@/features/capture/data';
import { useT } from '@/i18n';
import { Button, EmptyState, IconButton, identity, Loading, Screen, Segmented, Text, useLayout } from '@/ui/kit';

import { restoreOccurrence } from './actions';
import styles from './calendar.module.css';
import { openComplete, openSchedule, openSession } from './open';
import { findConflicts, loadOccurrences, type Occurrence } from './occurrences';
import { exportIcs } from './share';
import { OccurrenceCard } from './ui';
import { useNow } from './useNow';
import { WeekGrid } from './WeekGrid';

type View_ = 'week' | 'agenda';

/** Live sessions of the week starting at `start`. Keeps returning the previous week until the new one has loaded. */
function useWeek(start: string) {
  const [loaded, setLoaded] = useState<{ start: string; occs: Occurrence[] }>();
  useEffect(() => {
    let alive = true;
    const go = () =>
      loadOccurrences(start, addDays(start, 6)).then(
        (occs) => alive && setLoaded({ start, occs }),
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

function scrollToDay(date: string, animate = true) {
  const smooth = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.getElementById(`day-${date}`)?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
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
  const occs = loaded?.occs;
  const days = Array.from({ length: 7 }, (_, i) => addDays(shownStart, i));

  // Land on the requested day once the agenda for its week is on screen (a new week starts at its first day).
  useLayoutEffect(() => {
    if (!owners || !loaded || loaded.start !== weekStart || view !== 'agenda' || !pending.current) return;
    scrollToDay(pending.current, false);
    pending.current = null;
  }, [owners, loaded, view, weekStart]);

  const go = (date: string, target = date) => {
    setAnchor(date);
    if (startOfWeek(date) === weekStart) scrollToDay(target);
    else pending.current = target;
  };

  const byOwner = new Map<string, Owner>((owners ?? []).map((o) => [o.id, o]));
  const items = (occs ?? []).filter((o) => byOwner.has((o.studentId ?? o.groupId)!));
  const conflicts = findConflicts(items);
  const owner = (o: Occurrence) => byOwner.get((o.studentId ?? o.groupId)!)!;

  return (
    <Screen
      title={t('calendar.title')}
      subtitle={f.month(anchor)}
      section="calendar"
      scroll={false}
      maxWidth={1240}
      actions={
        <>
          <IconButton icon="download" label={t('calendar.export')} onClick={() => void exportIcs()} />
          <Button kind="primary" icon="plus" label={t('calendar.schedule')} onClick={() => openSchedule(anchor)} />
        </>
      }>
      <div className={styles.bar}>
        <div className={styles.toolbar}>
          <IconButton icon="chevron-left" label={t('calendar.prevWeek')} onClick={() => go(addDays(anchor, -7), addDays(weekStart, -7))} />
          <Button label={t('common.days.today')} onClick={() => go(today())} disabled={anchor === today()} />
          <IconButton icon="chevron-right" label={t('calendar.nextWeek')} onClick={() => go(addDays(anchor, 7), addDays(weekStart, 7))} />
          <span className={styles.spacer} />
          {wide ? (
            <div className={styles.views}>
              <Segmented<View_>
                aria-label={t('calendar.title')}
                value={view}
                onChange={setPicked}
                options={[
                  { value: 'week', label: t('calendar.view.week') },
                  { value: 'agenda', label: t('calendar.view.agenda') },
                ]}
              />
            </div>
          ) : null}
        </div>
        {view === 'agenda' ? (
          <div className={styles.strip}>
            {days.map((d) => {
              const mine = items.filter((o) => o.date === d && o.status === 'scheduled');
              return (
                <button
                  key={d}
                  type="button"
                  className={styles.dayBtn}
                  aria-pressed={d === anchor}
                  aria-current={d === today() ? 'date' : undefined}
                  aria-describedby={`ds-${d}`}
                  onClick={() => go(d)}>
                  <Text variant="caption">{f.weekday(isoWeekday(d), 'short')}</Text>
                  <Text variant="bodyStrong" tabular color="inherit">
                    {fromISODate(d).getDate()}
                  </Text>
                  <span id={`ds-${d}`} className="sr-only">
                    {`${f.relativeDay(d)}, ${t('calendar.sessionCount', { count: mine.length })}`}
                  </span>
                  <span className={styles.dots}>
                    {mine.slice(0, 3).map((o) => (
                      <i key={o.key} style={identity(owner(o).color)} />
                    ))}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      {!owners || !occs ? (
        <Loading />
      ) : view === 'week' ? (
        <WeekGrid days={days} items={items} conflicts={conflicts} owners={byOwner} now={now} />
      ) : (
        <div className={styles.scroll}>
          <div className={styles.agenda}>
            {owners.length === 0 ? <EmptyState icon="calendar" title={t('calendar.empty.title')} body={t('calendar.empty.body')} tint="calendar" /> : null}
            {days.map((d, di) => (
              <section key={d} id={`day-${d}`} className={styles.day} aria-labelledby={`dh-${d}`}>
                <div className={styles.dayHead}>
                  <Text variant="heading" id={`dh-${d}`} className={d === today() ? styles.todayText : undefined}>
                    {f.relativeDay(d)}
                  </Text>
                  <IconButton icon="plus" label={t('calendar.addOn', { date: f.relativeDay(d) })} onClick={() => openSchedule(d)} />
                </div>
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
                      onOpen={() => openSession(o)}
                      onComplete={() => openComplete(o)}
                      onRestore={() => void restoreOccurrence(o)}
                    />
                  ))}
              </section>
            ))}
          </div>
        </div>
      )}
    </Screen>
  );
}
