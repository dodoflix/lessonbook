import { type CSSProperties, Fragment, useEffect, useRef } from 'react';

import { fromISODate, isoWeekday, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { useT } from '@/i18n';
import { Icon, identity, Text } from '@/ui/kit';

import { layoutLanes } from './layout';
import { openItem, openLogAt } from './open';
import { endTimeOf, hhmm, minutes, type Occurrence, occurrenceState } from './occurrences';
import type { Now } from './ui';
import styles from './week.module.css';

const HOUR = 56; // px, keep in sync with --hour in week.module.css

/** Weekday names and dates above the grid, aligned with its columns. */
function WeekHead({ days }: { days: string[] }) {
  const f = useFormat();
  return (
    <div className={styles.head} aria-hidden>
      <span />
      {days.map((d) => (
        <div key={d} className={styles.headDay} data-today={d === today()}>
          <Text variant="caption" lines={1}>
            {f.weekday(isoWeekday(d), 'short')}
          </Text>
          <span className={styles.date}>
            <Text variant="bodyStrong" tabular color="inherit">
              {fromISODate(d).getDate()}
            </Text>
          </span>
        </div>
      ))}
    </div>
  );
}

/** Seven day columns of positioned sessions; click an empty spot to schedule at that time (snapped to 30 min). */
export function WeekGrid({ days, items, conflicts, owners, now }: { days: string[]; items: Occurrence[]; conflicts: Set<string>; owners: Map<string, Owner>; now: Now }) {
  const t = useT();
  const f = useFormat();
  const scroller = useRef<HTMLDivElement>(null);
  const timed = items.filter((o) => o.startTime);
  const untimed = items.filter((o) => !o.startTime);
  const startH = Math.min(8, ...timed.map((o) => Math.floor(minutes(o.startTime!) / 60)));
  const endH = Math.min(24, Math.max(18, ...timed.map((o) => Math.ceil((minutes(o.startTime!) + o.durationMin) / 60))));
  const top = (min: number) => ((min - startH * 60) / 60) * HOUR;

  // Start near the current time, or at the earliest of today's sessions still waiting for check-in (never clipped under the sticky head).
  const waiting = timed.filter((o) => o.date === now.date && ['now', 'checkin'].includes(occurrenceState(o, now.date, now.time))).map((o) => minutes(o.startTime!));
  const focus = days.includes(now.date) ? Math.min(minutes(now.time), ...waiting) : timed.length ? Math.min(...timed.map((o) => minutes(o.startTime!))) : 8 * 60;
  const week = days[0];
  useEffect(() => {
    scroller.current!.scrollTop = Math.max(0, top(focus) - HOUR / 2);
    // Only when the week changes, not on every minute tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [week]);

  return (
    <div ref={scroller} className={styles.scroll}>
      <div className={styles.top}>
        <WeekHead days={days} />
        {untimed.length ? (
          <div className={styles.allDay}>
            <span />
            {days.map((d) => (
              <div key={d} className={styles.allDayCol}>
                {untimed
                  .filter((o) => o.date === d)
                  .map((o) => {
                    const ow = owners.get((o.studentId ?? o.groupId)!)!;
                    const state = occurrenceState(o, now.date, now.time);
                    return (
                      <Fragment key={o.key}>
                        <span id={`d-${o.key}`} className="sr-only">
                          {[f.duration(o.durationMin), t(`calendar.state.${state}`)].join(', ')}
                        </span>
                        <button
                          type="button"
                          className={`${styles.event} ${styles.chip}`}
                          data-cancelled={state === 'cancelled'}
                          style={identity(ow.color)}
                          aria-describedby={`d-${o.key}`}
                          onClick={() => openItem(o)}>
                          <span className={styles.name}>
                            {state === 'done' ? <Icon name="check" size={12} /> : <i className={styles.dot} />}
                            <Text variant="caption" color="inherit" lines={1}>
                              {ow.name}
                            </Text>
                          </span>
                        </button>
                      </Fragment>
                    );
                  })}
              </div>
            ))}
          </div>
        ) : null}
      </div>
      <div className={styles.grid} style={{ '--hours': endH - startH } as CSSProperties}>
        <div className={styles.gutter} aria-hidden>
          {Array.from({ length: endH - startH }, (_, i) => (
            <Text key={i} variant="caption" tone="faint" tabular lines={1} className={styles.hour} style={{ top: i * HOUR - 8 }}>
              {f.time(hhmm((startH + i) * 60))}
            </Text>
          ))}
        </div>
        {days.map((d) => {
          const mine = timed.filter((o) => o.date === d);
          const lanes = layoutLanes(mine.map((o) => ({ start: minutes(o.startTime!), end: minutes(o.startTime!) + o.durationMin })));
          const isToday = d === today();
          return (
            <div key={d} className={styles.col} data-today={isToday}>
              <button
                type="button"
                tabIndex={-1}
                className={styles.slot}
                aria-label={t('calendar.addOn', { date: f.relativeDay(d) })}
                onClick={(e) => {
                  const y = Math.max(0, e.clientY - e.currentTarget.getBoundingClientRect().top);
                  openLogAt(d, hhmm(startH * 60 + Math.floor(((y / HOUR) * 60) / 30) * 30));
                }}
              />
              {isToday && minutes(now.time) >= startH * 60 && minutes(now.time) <= endH * 60 ? <span key={now.time} className={styles.now} style={{ top: top(minutes(now.time)) }} /> : null}
              {mine.map((o, i) => {
                const ow = owners.get((o.studentId ?? o.groupId)!)!;
                const state = occurrenceState(o, now.date, now.time);
                const cancelled = state === 'cancelled';
                const h = Math.max((o.durationMin / 60) * HOUR - 2, 22);
                const { lane, lanes: n } = lanes[i];
                return (
                  <div key={o.key} className={styles.cell} style={{ top: top(minutes(o.startTime!)) + 1, height: h, left: `${(lane / n) * 100}%`, width: `${100 / n}%` }}>
                    <span id={`d-${o.key}`} className="sr-only">
                      {[
                        `${f.time(o.startTime!)}–${f.time(endTimeOf(o.startTime!, o.durationMin))}`,
                        t(`calendar.state.${state}`),
                        conflicts.has(o.key) && t('calendar.conflict.badge'),
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                    <button
                      type="button"
                      className={styles.event}
                      data-conflict={conflicts.has(o.key)}
                      data-cancelled={cancelled}
                      style={identity(ow.color)}
                      aria-describedby={`d-${o.key}`}
                      onClick={() => openItem(o)}>
                      <span className={styles.name}>
                        {state === 'done' ? <Icon name="check" size={12} /> : <i className={styles.dot} />}
                        <Text variant="caption" color="inherit" lines={1}>
                          {ow.name}
                        </Text>
                      </span>
                      {h >= 40 ? (
                        <Text variant="caption" tone="muted" tabular lines={1}>
                          {f.time(o.startTime!)}
                        </Text>
                      ) : null}
                    </button>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
