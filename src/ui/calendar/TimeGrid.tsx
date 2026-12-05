import { type CSSProperties, Fragment, useEffect, useRef } from 'react';

import { Icon } from '../Icon';
import { identity } from '../identity';
import { isCoarse } from '../layout';
import { StickyHeader } from '../StickyHeader';
import { Text } from '../Text';
import { layoutLanes } from './lanes';
import styles from './TimeGrid.module.css';

export interface TimeGridDay {
  /** `YYYY-MM-DD`; events refer to it. */
  date: string;
  /** Short weekday name, already formatted. */
  weekday: string;
  dayOfMonth: number;
  /** Accessible name of the empty-slot button of this column. */
  addLabel: string;
}

export interface TimeGridEvent {
  key: string;
  day: string;
  /** Minutes since midnight; `null` for both = no start time: shown in the strip above the hours. */
  startMinutes: number | null;
  endMinutes: number | null;
  /** Identity colour index of the person the event is about. */
  color: number;
  title: string;
  /** Second line (the start time) once the block is tall enough for it. */
  subtitle?: string;
  /** Read after the visible text: range, state, overlap note. */
  description: string;
  /** `done` shows a check instead of the dot; `cancelled` is struck and dimmed. */
  state: 'upcoming' | 'done' | 'cancelled';
  conflict?: boolean;
}

const SNAP = 30; // minutes: a click on an empty spot schedules at the half hour above it
const MIN_BLOCK = 22; // px
/** Touch screens: every block is a finger target, so it is at least 44px and an hour is tall enough for a 30-minute lesson to reach it. */
const TOUCH_BLOCK = 44;
const TOUCH_HOUR = 96;
const SUBTITLE_FROM = 40; // px: shorter blocks only fit the title

/**
 * Week (or any run of days) as columns of positioned blocks: sticky day head, strip for events without a time, hour gutter,
 * side-by-side lanes for overlaps, today's column tinted and a now-line. Scrolls itself (give it a fixed-height parent) and
 * opens at `focusMinutes` whenever the first day changes. `showNow` turns the now-line off, `nowPulse` its once-a-minute swell.
 */
export function TimeGrid({
  days,
  events,
  startHour,
  endHour,
  hourHeight: hourHeightProp = 56,
  now,
  showNow = true,
  nowPulse = true,
  focusMinutes,
  hourLabel,
  onOpen,
  onAdd,
}: {
  days: TimeGridDay[];
  events: TimeGridEvent[];
  startHour: number;
  endHour: number;
  /** px per hour (at least 96 on touch screens, so a 30-minute block is a 44px target). */
  hourHeight?: number;
  /** The wall clock; its date is the highlighted "today". */
  now?: { date: string; minutes: number };
  showNow?: boolean;
  nowPulse?: boolean;
  /** Minute to scroll near on open (never clipped under the sticky head). */
  focusMinutes?: number;
  hourLabel: (hour: number) => string;
  onOpen: (key: string) => void;
  /** An empty spot was pressed: the day and the (snapped) minute. */
  onAdd?: (day: string, minutes: number) => void;
}) {
  const scroller = useRef<HTMLDivElement>(null);
  const touch = isCoarse();
  const hourHeight = touch ? Math.max(hourHeightProp, TOUCH_HOUR) : hourHeightProp;
  const minBlock = touch ? TOUCH_BLOCK : MIN_BLOCK;
  const top = (min: number) => ((min - startHour * 60) / 60) * hourHeight;
  const first = days[0]?.date;
  useEffect(() => {
    if (focusMinutes !== undefined) scroller.current!.scrollTop = Math.max(0, top(focusMinutes) - hourHeight / 2);
    // Only when the days change, not on every minute tick.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first]);

  const untimed = events.filter((e) => e.startMinutes === null);
  const timed = events.filter((e) => e.startMinutes !== null);
  const hours = endHour - startHour;
  const label = (e: TimeGridEvent) => (
    <span className={styles.name}>
      {e.state === 'done' ? <Icon name="check" size={12} /> : <i className={styles.dot} />}
      <Text variant="caption" tone="inherit" lines={1}>
        {e.title}
      </Text>
    </span>
  );

  return (
    <div ref={scroller} className={styles.scroll}>
      <StickyHeader>
        <div className={styles.head} aria-hidden>
          <span />
          {days.map((d) => (
            <div key={d.date} className={styles.headDay} data-today={d.date === now?.date}>
              <Text variant="caption" lines={1}>
                {d.weekday}
              </Text>
              <span className={styles.date}>
                <Text variant="bodyStrong" tabular tone="inherit">
                  {d.dayOfMonth}
                </Text>
              </span>
            </div>
          ))}
        </div>
        {untimed.length ? (
          <div className={styles.allDay}>
            <span />
            {days.map((d) => (
              <div key={d.date} className={styles.allDayCol}>
                {untimed
                  .filter((e) => e.day === d.date)
                  .map((e) => (
                    <Fragment key={e.key}>
                      <span id={`d-${e.key}`} className="sr-only">
                        {e.description}
                      </span>
                      <button type="button" className={`${styles.event} ${styles.chip}`} data-cancelled={e.state === 'cancelled'} style={identity(e.color)} aria-describedby={`d-${e.key}`} onClick={() => onOpen(e.key)}>
                        {label(e)}
                      </button>
                    </Fragment>
                  ))}
              </div>
            ))}
          </div>
        ) : null}
      </StickyHeader>
      <div className={styles.grid} style={{ '--hours': hours, '--hour': `${hourHeight}px` } as CSSProperties}>
        <div className={styles.gutter} aria-hidden>
          {Array.from({ length: hours }, (_, i) => (
            <span key={i} className={styles.hour} style={{ top: i * hourHeight - 8 }}>
              <Text variant="caption" tone="faint" tabular lines={1}>
                {hourLabel(startHour + i)}
              </Text>
            </span>
          ))}
        </div>
        {days.map((d) => {
          const mine = timed.filter((e) => e.day === d.date);
          const lanes = layoutLanes(mine.map((e) => ({ start: e.startMinutes!, end: e.endMinutes! })));
          const today = !!now && d.date === now.date;
          return (
            <div key={d.date} className={styles.col} data-today={today}>
              <button
                type="button"
                tabIndex={-1}
                className={styles.slot}
                aria-label={d.addLabel}
                onClick={(e) => {
                  const y = Math.max(0, e.clientY - e.currentTarget.getBoundingClientRect().top);
                  onAdd?.(d.date, startHour * 60 + Math.floor(((y / hourHeight) * 60) / SNAP) * SNAP);
                }}
              />
              {showNow && now && today && now.minutes >= startHour * 60 && now.minutes <= endHour * 60 ? (
                <span key={nowPulse ? now.minutes : undefined} className={styles.now} data-pulse={nowPulse ? '' : undefined} style={{ top: top(now.minutes) }} />
              ) : null}
              {mine.map((e, i) => {
                const h = Math.max(((e.endMinutes! - e.startMinutes!) / 60) * hourHeight - 2, minBlock);
                const { lane, lanes: n } = lanes[i];
                return (
                  <div key={e.key} className={styles.cell} style={{ top: top(e.startMinutes!) + 1, height: h, left: `${(lane / n) * 100}%`, width: `${100 / n}%` }}>
                    <span id={`d-${e.key}`} className="sr-only">
                      {e.description}
                    </span>
                    <button type="button" className={styles.event} data-conflict={!!e.conflict} data-cancelled={e.state === 'cancelled'} style={identity(e.color)} aria-describedby={`d-${e.key}`} onClick={() => onOpen(e.key)}>
                      {label(e)}
                      {e.subtitle && h >= SUBTITLE_FROM ? (
                        <Text variant="caption" tone="muted" tabular lines={1}>
                          {e.subtitle}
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
