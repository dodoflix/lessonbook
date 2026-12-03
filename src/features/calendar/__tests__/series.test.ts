import type { Slot } from '@/db/schema';

import { planSeriesChange, siblingsOf } from '../series';

const base = { updated_at: '', deleted: 0 as const };
const slot = (o: Partial<Slot>): Slot => ({ ...base, id: 's', weekday: 2, start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, starts_on: '2026-09-01', ends_on: null, ...o });
const tueThu = [slot({ id: 'tue' }), slot({ id: 'thu', weekday: 4 })];
const next = { weekdays: [4, 2], startTime: '17:00', durationMin: 45, student_id: 'a', group_id: null };

it('finds the slots created together, not unrelated ones', () => {
  const all = [...tueThu, slot({ id: 'other', student_id: 'b' }), slot({ id: 'ended', ends_on: '2026-10-01' }), slot({ id: 'later', start_time: '18:00' }), slot({ id: 'gone', deleted: 1 })];
  expect(siblingsOf(tueThu[0], all).map((s) => s.id)).toEqual(['tue', 'thu']);
});

describe('planSeriesChange', () => {
  it('ending from a date closes every weekday the day before', () => {
    expect(planSeriesChange(tueThu, '2026-12-08')).toEqual({ end: [{ id: 'tue', ends_on: '2026-12-07' }, { id: 'thu', ends_on: '2026-12-07' }], drop: [], create: [] });
  });
  it('drops slots that had not started and leaves already-ended ones alone', () => {
    const plan = planSeriesChange([slot({ id: 'new', starts_on: '2026-12-08' }), slot({ id: 'old', ends_on: '2026-12-01' })], '2026-12-08');
    expect(plan).toEqual({ end: [], drop: ['new'], create: [] });
  });
  it('editing ends the old series and starts the new one on the change date, keeping the span end', () => {
    const plan = planSeriesChange(tueThu.map((s) => ({ ...s, ends_on: '2027-06-30' })), '2026-12-08', next);
    expect(plan.end.map((e) => e.ends_on)).toEqual(['2026-12-07', '2026-12-07']);
    expect(plan.create).toEqual([
      { weekday: 2, start_time: '17:00', duration_min: 45, student_id: 'a', group_id: null, starts_on: '2026-12-08', ends_on: '2027-06-30' },
      { weekday: 4, start_time: '17:00', duration_min: 45, student_id: 'a', group_id: null, starts_on: '2026-12-08', ends_on: '2027-06-30' },
    ]);
  });
});
