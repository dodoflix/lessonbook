import type { Lesson, Slot } from '@/db/schema';
import { type Charge, lessonCharges, summarize } from '@/domain/charges';
import { expandOccurrences } from '@/features/calendar/occurrences';

import { agendaFor, dateParam, isValidDate, nextAttendance, saveKind, seriesSessionKey, weekSummary } from '../schedule';

const base = { updated_at: '', deleted: 0 as const };
const slot = (o: Partial<Slot>): Slot => ({ ...base, id: 's', weekday: 4, start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, starts_on: '2026-01-01', ends_on: null, ...o });
const lesson = (o: Partial<Lesson>): Lesson => ({
  ...base, id: 'l', date: '2026-12-03', start_time: null, duration_min: 60, student_id: 'a', group_id: null, topic: '', notes: '', homework: '',
  homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', event_key: null, lesson_count: null, billing: null, ...o,
});

describe('dates', () => {
  it('validates calendar dates', () => {
    expect(isValidDate('2026-02-28')).toBe(true);
    expect(isValidDate('2026-02-30')).toBe(false);
    expect(isValidDate('2026-2-3')).toBe(false);
  });
  it('falls back to today for junk params', () => expect(dateParam('today')).toBe(dateParam(undefined)));
});

describe('agendaFor', () => {
  // 2026-12-03 is a Thursday (ISO 4)
  const day = (slots: Slot[], lessons: Lesson[]) => agendaFor(expandOccurrences(slots, [], lessons, '2026-12-03', '2026-12-03'), lessons, '2026-12-03');

  it('pairs logged lessons with their session and lists unscheduled ones, by time', () => {
    const slots = [slot({ id: 's1', student_id: 'a', start_time: '15:00' }), slot({ id: 's2', student_id: 'b', start_time: '16:00' })];
    const lessons = [
      lesson({ id: 'l1', student_id: 'a', topic: 'Fractions', event_key: 's1:2026-12-03' }),
      lesson({ id: 'l2', student_id: 'c', start_time: '10:00' }),
      lesson({ id: 'old', date: '2026-12-02', student_id: 'b' }),
    ];
    expect(day(slots, lessons).map((i) => [i.key, i.lesson?.id])).toEqual([['l2', 'l2'], ['s1:2026-12-03', 'l1'], ['s2:2026-12-03', undefined]]);
  });

  it('applies window and weekday rules through the engine', () => {
    const slots = [slot({ id: 'tue', weekday: 2 }), slot({ id: 'future', starts_on: '2026-12-10' }), slot({ id: 'ended', ends_on: '2026-12-02' }), slot({ id: 'ok', start_time: '12:00' })];
    expect(day(slots, []).map((i) => i.occurrence?.slotId)).toEqual(['ok']);
  });
});

describe('weekSummary', () => {
  const ls = [
    lesson({ id: '1', duration_min: 90 }), // 60.00
    lesson({ id: '2', status: 'cancelled' }),
    lesson({ id: '3', status: 'no_show' }), // 40.00, not counted as taught
    lesson({ id: '4', status: 'no_show', billable: 0 }),
    lesson({ id: '5', student_id: null, group_id: 'g', rate_cents: 1500 }), // 15.00 × 3 attending
    lesson({ id: '6', student_id: 'b', rate_cents: 2500, lesson_count: 2, duration_min: 80 }), // 50.00, lesson billing
    lesson({ id: '7', student_id: null, group_id: 'h', rate_cents: 2000, lesson_count: 1 }), // group billing: 20.00 once
  ];
  const attendance = [
    { student_id: 'x', status: 'present' as const },
    { student_id: 'y', status: 'late' as const },
    { student_id: 'z', status: 'present' as const },
    { student_id: 'w', status: 'absent' as const },
  ];
  const charges: Record<string, Charge[]> = Object.fromEntries(
    ls.map((l) => [l.id, lessonCharges(l, { billing: l.group_id === 'g' ? 'per_student' : 'group', attendance: l.group_id === 'g' ? attendance : undefined })]),
  );

  it('skips cancelled, charges billable no-shows, counts taught lessons by lesson_count', () => {
    expect(weekSummary(ls, charges)).toEqual({ count: 1 + 1 + 2 + 1, minutes: 90 + 60 + 80 + 60, cents: 6000 + 4000 + 4500 + 5000 + 2000 });
  });

  it('totals exactly what Earnings summarize() bills for the same lessons', () => {
    const all = summarize(ls, charges, [], { from: '0000-01-01', to: '9999-12-31' });
    expect(weekSummary(ls, charges).cents).toBe(all.billedCents);
  });
});

it('cycles attendance present → late → absent → excused → present', () => {
  expect(nextAttendance('present')).toBe('late');
  expect(nextAttendance('excused')).toBe('present');
});

describe('what the Log sheet saves', () => {
  const now = { date: '2026-12-04', time: '10:00' };
  const kind = (date: string, time: string, repeat = false, editing = false) => saveKind({ editing, date, time, repeat }, now);

  it('past and untimed-today dates log a lesson', () => {
    expect(kind('2026-12-03', '')).toBe('lesson');
    expect(kind('2026-12-04', '')).toBe('lesson');
    expect(kind('2026-12-04', '09:30')).toBe('lesson');
  });

  it('a later time today or a future date plans a one-off session', () => {
    expect(kind('2026-12-04', '10:30')).toBe('event');
    expect(kind('2026-12-05', '09:00')).toBe('event');
  });

  it('repeat plans a series when future, and logs the lesson that starts it when not', () => {
    expect(kind('2026-12-05', '09:00', true)).toBe('series');
    expect(kind('2026-12-03', '09:00', true)).toBe('lesson+series');
  });

  it('editing a lesson or completing a session never plans', () => {
    expect(kind('2026-12-09', '09:00', false, true)).toBe('lesson');
  });

  it('the lesson that starts a series completes its session on that date', () => {
    const ids = new Map([[4, 'slot-thu'], [2, 'slot-tue']]);
    expect(seriesSessionKey(ids, '2026-12-03')).toBe('slot-thu:2026-12-03'); // a Thursday
    expect(seriesSessionKey(ids, '2026-12-05')).toBeUndefined(); // a Saturday: no slot meets it
  });
});
