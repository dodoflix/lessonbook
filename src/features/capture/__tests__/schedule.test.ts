import type { Lesson, Slot } from '@/db/schema';

import { agendaFor, dateParam, isValidDate, nextAttendance, parseTime, slotsOn, weekSummary } from '../schedule';

const base = { updated_at: '', deleted: 0 as const };
const slot = (o: Partial<Slot>): Slot => ({ ...base, id: 's', weekday: 4, start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, starts_on: '2026-01-01', ends_on: null, ...o });
const lesson = (o: Partial<Lesson>): Lesson => ({
  ...base, id: 'l', date: '2026-12-03', start_time: null, duration_min: 60, student_id: 'a', group_id: null, topic: '', notes: '', homework: '',
  homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', ...o,
});

describe('parseTime', () => {
  it.each([['9', '09:00'], ['930', '09:30'], ['9.30', '09:30'], ['16:05', '16:05'], [' 7:45 ', '07:45']])('%s → %s', (i, o) => expect(parseTime(i)).toBe(o));
  it.each(['', '24:00', '12:60', 'abc', '9:5'])('rejects %j', (i) => expect(parseTime(i)).toBeNull());
});

describe('dates', () => {
  it('validates calendar dates', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
  });
  it('falls back to today for junk params', () => expect(dateParam('today')).toBe(dateParam(undefined)));
});

describe('slotsOn', () => {
  // 2026-12-03 is a Thursday (ISO 4)
  it('filters by weekday and validity window, sorted by time', () => {
    const slots = [
      slot({ id: 'late', start_time: '17:00' }),
      slot({ id: 'early', start_time: '09:00' }),
      slot({ id: 'tue', weekday: 2 }),
      slot({ id: 'future', starts_on: '2026-12-10' }),
      slot({ id: 'ended', ends_on: '2026-12-02' }),
      slot({ id: 'lastday', ends_on: '2026-12-03', start_time: '12:00' }),
    ];
    expect(slotsOn(slots, '2026-12-03').map((s) => s.id)).toEqual(['early', 'lastday', 'late']);
  });
});

describe('agendaFor', () => {
  it('pairs logged lessons with their slot and lists the rest', () => {
    const slots = [slot({ id: 's1', student_id: 'a', start_time: '15:00' }), slot({ id: 's2', student_id: 'b', start_time: '16:00' })];
    const lessons = [
      lesson({ id: 'l1', student_id: 'a', topic: 'Fractions' }),
      lesson({ id: 'l2', student_id: 'c', start_time: '10:00' }),
      lesson({ id: 'old', date: '2026-12-02', student_id: 'b' }),
    ];
    const items = agendaFor(slots, lessons, '2026-12-03');
    expect(items.map((i) => [i.key, i.lesson?.id])).toEqual([['l2', 'l2'], ['s1', 'l1'], ['s2', undefined]]);
  });
  it('gives two same-owner slots one lesson each', () => {
    const slots = [slot({ id: 's1', start_time: '09:00' }), slot({ id: 's2', start_time: '11:00' })];
    const lessons = [lesson({ id: 'x', start_time: '11:00' }), lesson({ id: 'y', start_time: '09:00' })];
    expect(agendaFor(slots, lessons, '2026-12-03').map((i) => i.lesson?.id)).toEqual(['y', 'x']);
  });
});

describe('weekSummary', () => {
  it('skips cancelled, charges billable no-shows, multiplies per-student groups', () => {
    const ls = [
      lesson({ id: '1', duration_min: 90 }), // 60.00
      lesson({ id: '2', status: 'cancelled' }),
      lesson({ id: '3', status: 'no_show' }), // 40.00, not counted as taught
      lesson({ id: '4', status: 'no_show', billable: 0 }),
      lesson({ id: '5', student_id: null, group_id: 'g', rate_cents: 1500 }), // 15.00 × 3
    ];
    expect(weekSummary(ls, (l) => (l.group_id ? 3 : 1))).toEqual({ count: 2, minutes: 150, cents: 6000 + 4000 + 4500 });
  });
});

it('cycles attendance present → late → absent → excused → present', () => {
  expect(nextAttendance('present')).toBe('late');
  expect(nextAttendance('excused')).toBe('present');
});
