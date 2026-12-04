/** Pure planning of series edits; `actions.ts` applies the plans. History stays intact: slots are ended, never rewritten. */
import type { CalendarEvent, Slot } from '@/db/schema';
import { addDays, isoWeekday } from '@/domain/dates';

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

type EventRow = Omit<CalendarEvent, 'updated_at' | 'deleted'>;

/**
 * Overrides to recreate under the new slots after an edit: every override of the old series whose
 * original date is on/after `from` and still in the new series (weekday kept, inside its span).
 * A real reschedule keeps its own date/time/duration; a plain cancel/restore adopts the new shape.
 * `created` maps weekday → new slot id.
 */
export function carryOverrides(overrides: CalendarEvent[], series: Slot[], created: Map<number, string>, from: string, next: SeriesSpec, until: string | null): EventRow[] {
  const out: EventRow[] = [];
  for (const e of overrides) {
    const old = series.find((s) => s.id === e.slot_id);
    const orig = e.id.slice(e.id.lastIndexOf(':') + 1);
    const target = created.get(isoWeekday(orig));
    if (!old || !target || orig < from || (until !== null && orig > until)) continue;
    const moved = e.date !== orig || (e.start_time ?? old.start_time) !== old.start_time || e.duration_min !== old.duration_min;
    out.push({
      id: `${target}:${orig}`,
      slot_id: target,
      date: moved ? e.date : orig,
      start_time: moved ? (e.start_time ?? old.start_time) : next.startTime,
      duration_min: moved ? e.duration_min : next.durationMin,
      student_id: next.student_id,
      group_id: next.group_id,
      status: e.status,
      note: e.note,
    });
  }
  return out;
}
