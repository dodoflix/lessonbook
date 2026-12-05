/** Writes behind the calendar UI. Plain overrides/one-offs go to `events`, series to `slots`; nothing is hard-deleted. */
import { query, remove, save, transaction } from '@/db/db';
import type { CalendarEvent, Slot } from '@/db/schema';

import type { Occurrence } from './occurrences';
import { carryOverrides, planSeriesChange, type SeriesSpec, siblingsOf } from './series';

const ownerOf = (o: Pick<Occurrence, 'studentId' | 'groupId'>) => ({ student_id: o.studentId, group_id: o.groupId });

export interface When {
  date: string;
  startTime: string;
  durationMin: number;
}

export const scheduleOneOff = (owner: Pick<SeriesSpec, 'student_id' | 'group_id'>, w: When) =>
  save('events', { slot_id: null, date: w.date, start_time: w.startTime, duration_min: w.durationMin, ...owner, status: 'scheduled', note: '' });

/** One slot per weekday, all starting `from` (the engine aligns each to its first matching date). Returns weekday → slot id. Writes inside the caller's `transaction()`. */
export async function scheduleWeekly(spec: SeriesSpec, from: string, endsOn: string | null): Promise<Map<number, string>> {
  const ids = new Map<number, string>();
  for (const weekday of spec.weekdays) {
    ids.set(weekday, await save('slots', { weekday, start_time: spec.startTime, duration_min: spec.durationMin, student_id: spec.student_id, group_id: spec.group_id, starts_on: from, ends_on: endsOn }));
  }
  return ids;
}

/** Write this session's override row (one-offs are their own row). */
const writeOverride = (o: Occurrence, patch: Partial<CalendarEvent>) =>
  save('events', { id: o.key, slot_id: o.slotId, date: o.date, start_time: o.startTime, duration_min: o.durationMin, ...ownerOf(o), status: 'scheduled', note: '', ...patch });

export const cancelOccurrence = (o: Occurrence) => writeOverride(o, { status: 'cancelled' });
export const restoreOccurrence = (o: Occurrence) => writeOverride(o, { status: 'scheduled' });
export const rescheduleOccurrence = (o: Occurrence, w: When) => writeOverride(o, { date: w.date, start_time: w.startTime, duration_min: w.durationMin, status: 'scheduled' });
export const deleteOneOff = (o: Occurrence) => remove('events', o.key);

async function applyPlan(slotId: string, from: string, next?: SeriesSpec) {
  const all = await query<Slot>('SELECT * FROM slots WHERE deleted = 0');
  const slot = all.find((s) => s.id === slotId);
  if (!slot) return;
  const series = siblingsOf(slot, all);
  const plan = planSeriesChange(series, from, next);
  const overrides = next
    ? await query<CalendarEvent>(`SELECT * FROM events WHERE deleted = 0 AND slot_id IN (${series.map(() => '?').join(',')})`, series.map((s) => s.id))
    : [];
  await transaction(async () => {
    for (const e of plan.end) await save('slots', e);
    for (const id of plan.drop) await remove('slots', id);
    const created = new Map<number, string>();
    for (const s of plan.create) created.set(s.weekday, await save('slots', s));
    if (next) for (const row of carryOverrides(overrides, series, created, from, next, plan.create[0]?.ends_on ?? null)) await save('events', row);
  });
}

/** Stop the series of `slotId` from `from` on; earlier sessions and their lessons stay. */
export const endSeriesFrom = (slotId: string, from: string) => applyPlan(slotId, from);

/** Change time/duration/weekdays/owner from `from` on; earlier sessions keep the old shape. */
export const editSeriesFrom = (slotId: string, from: string, next: SeriesSpec) => applyPlan(slotId, from, next);
