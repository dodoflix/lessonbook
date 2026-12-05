import { identity } from '../identity';
import { Grid } from '../Stack';
import { Text } from '../Text';
import styles from './DayStrip.module.css';

export interface DayStripDay {
  /** `YYYY-MM-DD`. */
  date: string;
  /** Short weekday name, already formatted. */
  weekday: string;
  dayOfMonth: number;
  today?: boolean;
  /** Identity colour of each session that day; the first three are drawn. */
  dots: number[];
  /** Read after the day: "Today, 2 sessions". */
  description: string;
}

const MAX_DOTS = 3;

/**
 * Seven days as a row of buttons: the selected one filled, today outlined, a dot per session. `compactOnShort` trims
 * the height on landscape phones so the list below keeps its room.
 */
export function DayStrip({ days, selected, onSelect, compactOnShort = true }: { days: DayStripDay[]; selected: string; onSelect: (date: string) => void; compactOnShort?: boolean }) {
  return (
    <Grid columns={7} gap="xs" maxWidth="reading">
      {days.map((d) => (
        <button
          key={d.date}
          type="button"
          className={styles.day}
          data-compact={compactOnShort ? '' : undefined}
          aria-pressed={d.date === selected}
          aria-current={d.today ? 'date' : undefined}
          aria-describedby={`ds-${d.date}`}
          onClick={() => onSelect(d.date)}>
          <span className={styles.weekday}>
            <Text variant="caption" tone="inherit">
              {d.weekday}
            </Text>
          </span>
          <Text variant="bodyStrong" tabular tone="inherit">
            {d.dayOfMonth}
          </Text>
          <span id={`ds-${d.date}`} className="sr-only">
            {d.description}
          </span>
          <span className={styles.dots}>
            {d.dots.slice(0, MAX_DOTS).map((c, i) => (
              <i key={i} style={identity(c)} />
            ))}
          </span>
        </button>
      ))}
    </Grid>
  );
}
