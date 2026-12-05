import type { CalendarEvent, Slot } from '@/db/schema';

import { expandOccurrences } from '../occurrences';
import { carryOverrides, planSeriesChange, siblingsOf } from '../series';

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

const override = (o: Partial<CalendarEvent>): CalendarEvent => ({ ...base, id: 'tue:2026-12-15', slot_id: 'tue', date: '2026-12-15', start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, status: 'scheduled', note: '', ...o });
const lessonRow = (o: object) => ({ ...base, id: 'l', date: '2026-12-15', start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, topic: '', notes: '', homework: '', homework_status: null, status: 'done' as const, billable: 1 as const, rate_cents: 4000, created_at: '', event_key: null, lesson_count: null, billing: null, ...o });

describe('carryOverrides', () => {
  const created = new Map([[2, 'newTue'], [4, 'newThu']]);
  const carry = (es: CalendarEvent[], until: string | null = null) => carryOverrides(es, tueThu, created, '2026-12-08', next, until);

  it('keeps a rescheduled session at its own date, time and duration, under the new slot', () => {
    const [row] = carry([override({ date: '2026-12-16', start_time: '11:00', duration_min: 30 })]);
    expect(row).toMatchObject({ id: 'newTue:2026-12-15', slot_id: 'newTue', date: '2026-12-16', start_time: '11:00', duration_min: 30, status: 'scheduled' });
  });

  it('cancelled sessions stay cancelled and adopt the new time; restored ones need no row change in shape', () => {
    const [row] = carry([override({ status: 'cancelled' })]);
    expect(row).toMatchObject({ id: 'newTue:2026-12-15', date: '2026-12-15', start_time: '17:00', duration_min: 45, status: 'cancelled' });
  });

  it('drops overrides before the change date, past the new end, or on weekdays no longer in the series', () => {
    expect(carry([override({ id: 'tue:2026-12-01', date: '2026-12-01' })])).toEqual([]);
    expect(carry([override({})], '2026-12-14')).toEqual([]);
    expect(carryOverrides([override({})], tueThu, new Map([[4, 'newThu']]), '2026-12-08', next, null)).toEqual([]);
  });

  it('a rescheduled future session survives a series edit end to end', () => {
    const plan = planSeriesChange(tueThu, '2026-12-08', next);
    const ended = tueThu.map((s) => ({ ...s, ends_on: '2026-12-07' }));
    const fresh = plan.create.map((c, i) => ({ ...base, ...c, id: `new${i}` }));
    const rows = carryOverrides([override({ date: '2026-12-16', start_time: '11:00' })], tueThu, new Map(fresh.map((s) => [s.weekday, s.id])), '2026-12-08', next, null);
    const ev = rows.map((r) => ({ ...base, ...r }));
    const occs = expandOccurrences([...ended, ...fresh], ev, [], '2026-12-14', '2026-12-18');
    expect(occs.filter((o) => o.studentId === 'a').map((o) => [o.date, o.startTime])).toEqual([['2026-12-16', '11:00'], ['2026-12-17', '17:00']]);
  });
});

describe('series edits keep history visible', () => {
  it('a session logged after the change date stays completed when the series is edited', () => {
    const plan = planSeriesChange(tueThu, '2026-12-08', next);
    const ended = tueThu.map((s) => ({ ...s, ends_on: '2026-12-07' }));
    const fresh = plan.create.map((c, i) => ({ ...base, ...c, id: `new${i}` }));
    const logged = lessonRow({ event_key: 'tue:2026-12-15', start_time: '16:00' });
    const occs = expandOccurrences([...ended, ...fresh], [], [logged], '2026-12-15', '2026-12-15');
    expect(occs).toHaveLength(1);
    expect(occs[0]).toMatchObject({ key: 'new0:2026-12-15', lessonId: 'l' });
  });

  it('ending a series from a logged session keeps that session and its slot (even one starting that day)', () => {
    const today = slot({ id: 'fresh', starts_on: '2026-12-15', ends_on: null });
    const plan = planSeriesChange([today], '2026-12-16'); // SessionDetail passes logged date + 1
    expect(plan).toEqual({ end: [{ id: 'fresh', ends_on: '2026-12-15' }], drop: [], create: [] });
    const occs = expandOccurrences([{ ...today, ends_on: '2026-12-15' }], [], [lessonRow({ event_key: 'fresh:2026-12-15' })], '2026-12-14', '2026-12-30');
    expect(occs.map((o) => [o.date, o.lessonId])).toEqual([['2026-12-15', 'l']]);
  });
});
