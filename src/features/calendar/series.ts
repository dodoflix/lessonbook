/** Pure planning of series edits; `actions.ts` applies the plans. History stays intact: slots are ended, never rewritten. */
import type { Slot } from '@/db/schema';
import { addDays } from '@/domain/dates';

type Owned = Pick<Slot, 'student_id' | 'group_id'>;

export interface SeriesSpec extends Owned {
  weekdays: number[];
  startTime: string;
  durationMin: number;
}

export interface SeriesPlan {
  /** Slots whose last day becomes `ends_on`. */
  end: { id: string; ends_on: string }[];
  /** Slots that never took effect before the change date: removed outright. */
  drop: string[];
  /** Fresh slots (one per weekday) starting at the change date. */
  create: Omit<Slot, 'id' | 'updated_at' | 'deleted'>[];
}

/** The slots created together with `slot` ("Tue & Thu"): same owner, time, duration and span. */
export const siblingsOf = (slot: Slot, all: Slot[]) =>
  all.filter(
    (s) =>
      !s.deleted &&
      s.student_id === slot.student_id &&
      s.group_id === slot.group_id &&
      s.start_time === slot.start_time &&
      s.duration_min === slot.duration_min &&
      s.starts_on === slot.starts_on &&
      s.ends_on === slot.ends_on,
  );

/** End `series` before `from` (the occurrence on `from` is gone); with `next`, continue as that from `from`. */
export function planSeriesChange(series: Slot[], from: string, next?: SeriesSpec): SeriesPlan {
  const plan: SeriesPlan = { end: [], drop: [], create: [] };
  for (const s of series) {
    if (s.ends_on !== null && s.ends_on < from) continue;
    if (s.starts_on >= from) plan.drop.push(s.id);
    else plan.end.push({ id: s.id, ends_on: addDays(from, -1) });
  }
  if (next) {
    const ends_on = series[0]?.ends_on ?? null;
    for (const weekday of [...next.weekdays].sort()) {
      plan.create.push({ weekday, start_time: next.startTime, duration_min: next.durationMin, student_id: next.student_id, group_id: next.group_id, starts_on: from, ends_on });
    }
  }
  return plan;
}
