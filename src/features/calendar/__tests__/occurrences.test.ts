import type { CalendarEvent, Lesson, Slot } from '@/db/schema';

import { adHocOccurrences, endTimeOf, expandOccurrences, findConflicts, occurrenceState, originalDate, pickUpNext, withoutFutureOfArchived } from '../occurrences';

const base = { updated_at: '', deleted: 0 as const };
// 2026-12-01 is a Tuesday.
const slot = (o: Partial<Slot>): Slot => ({ ...base, id: 's', weekday: 2, start_time: '16:00', duration_min: 60, student_id: 'a', group_id: null, starts_on: '2026-01-01', ends_on: null, ...o });
const event = (o: Partial<CalendarEvent>): CalendarEvent => ({ ...base, id: 'e', slot_id: null, date: '2026-12-01', start_time: '10:00', duration_min: 30, student_id: 'a', group_id: null, status: 'scheduled', note: '', ...o });
const lesson = (o: Partial<Lesson>): Lesson => ({
  ...base, id: 'l', date: '2026-12-01', start_time: null, duration_min: 60, student_id: 'a', group_id: null, topic: '', notes: '', homework: '',
  homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', event_key: null, lesson_count: null, billing: null, ...o,
});
const dates = (xs: { date: string }[]) => xs.map((x) => x.date);

describe('series expansion', () => {
  it('expands a weekly slot across weeks, aligned to the weekday', () => {
    const occs = expandOccurrences([slot({})], [], [], '2026-12-02', '2026-12-31');
    expect(dates(occs)).toEqual(['2026-12-08', '2026-12-15', '2026-12-22', '2026-12-29']);
    expect(occs[0]).toMatchObject({ key: 's:2026-12-08', slotId: 's', eventId: null, startTime: '16:00', durationMin: 60, status: 'scheduled', lessonId: null });
  });

  it('includes both range ends and respects starts_on / ends_on', () => {
    const s = slot({ starts_on: '2026-12-08', ends_on: '2026-12-22' });
    expect(dates(expandOccurrences([s], [], [], '2026-12-01', '2026-12-29'))).toEqual(['2026-12-08', '2026-12-15', '2026-12-22']);
    expect(dates(expandOccurrences([s], [], [], '2026-12-08', '2026-12-08'))).toEqual(['2026-12-08']);
    expect(expandOccurrences([s], [], [], '2026-12-23', '2026-12-31')).toEqual([]);
  });

  it('starts_on mid-week does not shift the weekday', () => {
    expect(dates(expandOccurrences([slot({ starts_on: '2026-12-03' })], [], [], '2026-12-01', '2026-12-15'))).toEqual(['2026-12-08', '2026-12-15']);
  });

  it('is DST safe: weekly stays on the weekday across clock changes', () => {
    const tue = expandOccurrences([slot({})], [], [], '2026-03-20', '2026-04-10');
    expect(tue.every((o) => new Date(`${o.date}T12:00:00`).getDay() === 2)).toBe(true);
    expect(dates(tue)).toEqual(['2026-03-24', '2026-03-31', '2026-04-07']);
    const fall = expandOccurrences([slot({ weekday: 7 })], [], [], '2026-10-20', '2026-11-10');
    expect(dates(fall)).toEqual(['2026-10-25', '2026-11-01', '2026-11-08']);
  });

  it('ignores deleted slots and sorts by date then time', () => {
    const occs = expandOccurrences([slot({ id: 'late', start_time: '18:00' }), slot({ id: 'early', start_time: '09:00' }), slot({ id: 'gone', deleted: 1 })], [], [], '2026-12-01', '2026-12-01');
    expect(occs.map((o) => o.slotId)).toEqual(['early', 'late']);
  });
});

describe('overrides', () => {
  const s = slot({});
  it('cancel hides nothing but marks the session cancelled', () => {
    const occs = expandOccurrences([s], [event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-08', start_time: '16:00', status: 'cancelled' })], [], '2026-12-01', '2026-12-15');
    expect(occs.map((o) => [o.date, o.status])).toEqual([['2026-12-01', 'scheduled'], ['2026-12-08', 'cancelled'], ['2026-12-15', 'scheduled']]);
  });

  it('reschedule within range replaces the generated session', () => {
    const e = event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-09', start_time: '11:30', duration_min: 45 });
    const occs = expandOccurrences([s], [e], [], '2026-12-01', '2026-12-15');
    expect(occs.map((o) => [o.date, o.startTime, o.durationMin, o.key])).toEqual([
      ['2026-12-01', '16:00', 60, 's:2026-12-01'],
      ['2026-12-09', '11:30', 45, 's:2026-12-08'],
      ['2026-12-15', '16:00', 60, 's:2026-12-15'],
    ]);
    expect(occs[1]).toMatchObject({ slotId: 's', eventId: 's:2026-12-08' });
  });

  it('moved out of range is hidden; moved into range shows although the original date is outside', () => {
    const out = event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-20', start_time: '16:00' });
    expect(dates(expandOccurrences([s], [out], [], '2026-12-07', '2026-12-14'))).toEqual([]);
    expect(dates(expandOccurrences([s], [out], [], '2026-12-18', '2026-12-24'))).toEqual(['2026-12-20', '2026-12-22']);
  });

  it('falls back to the slot start time and ignores overrides of ended, deleted or missing slots', () => {
    const e = event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-09', start_time: null });
    expect(expandOccurrences([s], [e], [], '2026-12-09', '2026-12-09')[0].startTime).toBe('16:00');
    expect(dates(expandOccurrences([slot({ ends_on: '2026-12-07' })], [e], [], '2026-12-01', '2026-12-31'))).toEqual(['2026-12-01']); // retired override
    expect(expandOccurrences([slot({ deleted: 1 })], [e], [], '2026-12-01', '2026-12-31')).toEqual([]);
    expect(expandOccurrences([], [e], [], '2026-12-01', '2026-12-31')).toEqual([]);
  });

  it('a deleted override reverts to the plain series', () => {
    const e = event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-09', deleted: 1 });
    expect(dates(expandOccurrences([s], [e], [], '2026-12-08', '2026-12-15'))).toEqual(['2026-12-08', '2026-12-15']);
  });

  it('knows the original date of a series key', () => expect(originalDate('abc-def:2026-12-08')).toBe('2026-12-08'));
});

describe('one-offs', () => {
  it('shows on its date only, with its own key', () => {
    const e = event({ id: 'one', date: '2026-12-05' });
    expect(expandOccurrences([], [e], [], '2026-12-01', '2026-12-04')).toEqual([]);
    expect(expandOccurrences([], [e], [], '2026-12-05', '2026-12-05')[0]).toMatchObject({ key: 'one', slotId: null, eventId: 'one', startTime: '10:00', durationMin: 30 });
  });
  it('keeps a cancelled one-off visible as cancelled; skips deleted', () => {
    expect(expandOccurrences([], [event({ id: 'x', status: 'cancelled' })], [], '2026-12-01', '2026-12-01')[0].status).toBe('cancelled');
    expect(expandOccurrences([], [event({ id: 'y', deleted: 1 })], [], '2026-12-01', '2026-12-01')).toEqual([]);
  });
});

describe('completion link', () => {
  it('joins lessons by event_key, including rescheduled and one-off sessions', () => {
    const e = event({ id: 's:2026-12-08', slot_id: 's', date: '2026-12-09', start_time: '11:00' });
    const one = event({ id: 'one', date: '2026-12-10' });
    const occs = expandOccurrences([slot({})], [e, one], [lesson({ id: 'l1', event_key: 's:2026-12-08', date: '2026-12-09' }), lesson({ id: 'l2', event_key: 'one', date: '2026-12-10' })], '2026-12-01', '2026-12-15');
    expect(occs.map((o) => [o.key, o.lessonId])).toEqual([['s:2026-12-01', null], ['s:2026-12-08', 'l1'], ['one', 'l2'], ['s:2026-12-15', null]]);
    expect(occs[1].lesson?.id).toBe('l1');
  });

  it('adopts unkeyed same-day lessons of the same owner, once each', () => {
    const slots = [slot({ id: 'a1', start_time: '09:00' }), slot({ id: 'a2', start_time: '11:00' }), slot({ id: 'b', student_id: 'b' })];
    const ls = [lesson({ id: 'x', start_time: '11:00' }), lesson({ id: 'y', start_time: '09:00' }), lesson({ id: 'z', student_id: 'c' })];
    expect(expandOccurrences(slots, [], ls, '2026-12-01', '2026-12-01').map((o) => [o.slotId, o.lessonId])).toEqual([['a1', 'y'], ['a2', 'x'], ['b', null]]);
  });

  it('a lesson keyed to another live session is never adopted; cancelled sessions adopt nothing', () => {
    const keyed = lesson({ id: 'k', event_key: 'one' });
    const occs = expandOccurrences([slot({})], [event({ id: 'one', date: '2026-12-02' })], [keyed], '2026-12-01', '2026-12-02');
    expect(occs.map((o) => [o.key, o.lessonId])).toEqual([['s:2026-12-01', null], ['one', 'k']]);
    const c = event({ id: 's:2026-12-01', slot_id: 's', date: '2026-12-01', status: 'cancelled' });
    expect(expandOccurrences([slot({})], [c], [lesson({})], '2026-12-01', '2026-12-01')[0].lessonId).toBeNull();
  });

  it('a stale key (series edited since) falls back to owner + date, so the session stays completed', () => {
    const l = lesson({ id: 'x', event_key: 'oldslot:2026-12-08', date: '2026-12-08' });
    const occs = expandOccurrences([slot({ id: 'newslot', starts_on: '2026-12-08' })], [], [l], '2026-12-01', '2026-12-15');
    expect(occs.map((o) => [o.key, o.lessonId])).toEqual([['newslot:2026-12-08', 'x'], ['newslot:2026-12-15', null]]);
  });

  it('ignores deleted lessons', () => {
    expect(expandOccurrences([slot({})], [], [lesson({ event_key: 's:2026-12-01', deleted: 1 })], '2026-12-01', '2026-12-01')[0].lessonId).toBeNull();
  });
});

describe('ad hoc lessons', () => {
  const adHoc = (lessons: Lesson[], slots: Slot[] = [], from = '2026-12-01', to = '2026-12-07') =>
    adHocOccurrences(expandOccurrences(slots, [], lessons, from, to), lessons, from, to);

  it('a lesson on a day without a session becomes an item carrying its lesson', () => {
    const l = lesson({ id: 'x', date: '2026-12-03', start_time: '09:30', duration_min: 45 });
    expect(adHoc([l])).toEqual([
      expect.objectContaining({ key: 'x', slotId: null, eventId: null, date: '2026-12-03', startTime: '09:30', durationMin: 45, studentId: 'a', lessonId: 'x', lesson: l }),
    ]);
  });

  it('a lesson that completes a session is not shown twice, keyed or not', () => {
    const keyed = lesson({ id: 'k', event_key: 's:2026-12-01' });
    const loose = lesson({ id: 'u' });
    expect(adHoc([keyed], [slot({})])).toEqual([]);
    expect(adHoc([loose], [slot({})])).toEqual([]);
  });

  it('another owner on a session day, a second lesson that day and untimed lessons still show', () => {
    const other = lesson({ id: 'o', student_id: 'b' });
    const second = lesson({ id: 'second' });
    expect(adHoc([lesson({ id: 'first' }), second, other], [slot({})]).map((o) => o.key).sort()).toEqual(['o', 'second']);
  });

  it('hides deleted lessons and lessons outside the range', () => {
    expect(adHoc([lesson({ id: 'd', deleted: 1 }), lesson({ id: 'out', date: '2026-12-08' })])).toEqual([]);
  });
});

describe('findConflicts', () => {
  const at = (o: Partial<CalendarEvent>) => event({ student_id: 'x', ...o });
  const run = (...es: CalendarEvent[]) => [...findConflicts(expandOccurrences([], es, [], '2026-12-01', '2026-12-31'))].sort();
  it('flags overlapping sessions on one date, not touching or other days', () => {
    expect(run(at({ id: 'a', start_time: '10:00', duration_min: 60 }), at({ id: 'b', start_time: '10:30', duration_min: 30 }), at({ id: 'c', start_time: '11:00' }))).toEqual(['a', 'b']);
    expect(run(at({ id: 'a', start_time: '10:00' }), at({ id: 'b', start_time: '11:00' }))).toEqual([]);
    expect(run(at({ id: 'a' }), at({ id: 'b', date: '2026-12-02' }))).toEqual([]);
  });
  it('a long session overlaps everything inside it; cancelled and untimed never conflict', () => {
    expect(run(at({ id: 'a', start_time: '09:00', duration_min: 240 }), at({ id: 'b', start_time: '10:00' }), at({ id: 'c', start_time: '12:00' }))).toEqual(['a', 'b', 'c']);
    expect(run(at({ id: 'a' }), at({ id: 'b', status: 'cancelled' }), at({ id: 'c', start_time: null }))).toEqual([]);
  });
  it('a cancelled lesson frees its time', () => {
    const occs = expandOccurrences([], [at({ id: 'a', start_time: '10:00' }), at({ id: 'b', start_time: '10:00' })], [lesson({ event_key: 'a', status: 'cancelled' })], '2026-12-01', '2026-12-01');
    expect(findConflicts(occs).size).toBe(0);
  });
});

describe('occurrenceState', () => {
  const occ = (o: Partial<CalendarEvent>, ls: Lesson[] = []) => expandOccurrences([], [event({ id: 'a', start_time: '10:00', duration_min: 60, ...o })], ls, '2026-12-01', '2026-12-31')[0];
  it('moves upcoming → now → checkin through the day', () => {
    const o = occ({});
    expect(occurrenceState(o, '2026-12-01', '09:59')).toBe('upcoming');
    expect(occurrenceState(o, '2026-12-01', '10:00')).toBe('now');
    expect(occurrenceState(o, '2026-12-01', '10:59')).toBe('now');
    expect(occurrenceState(o, '2026-12-01', '11:00')).toBe('checkin');
    expect(occurrenceState(o, '2026-12-02', '08:00')).toBe('checkin');
    expect(occurrenceState(o, '2026-11-30', '23:00')).toBe('upcoming');
  });
  it('lesson and cancellation win over the clock', () => {
    expect(occurrenceState(occ({}, [lesson({ event_key: 'a' })]), '2026-12-05', '00:00')).toBe('done');
    expect(occurrenceState(occ({}, [lesson({ event_key: 'a', status: 'no_show' })]), '2026-12-05', '00:00')).toBe('no_show');
    expect(occurrenceState(occ({}, [lesson({ event_key: 'a', status: 'cancelled' })]), '2026-12-01', '10:30')).toBe('cancelled');
    expect(occurrenceState(occ({ status: 'cancelled' }), '2026-12-01', '10:30')).toBe('cancelled');
  });
  it('untimed sessions are due all day', () => expect(occurrenceState(occ({ start_time: null }), '2026-12-01', '03:00')).toBe('now'));
});

it('computes end times past midnight', () => {
  expect(endTimeOf('16:30', 90)).toBe('18:00');
  expect(endTimeOf('23:30', 60)).toBe('00:30');
});

describe('pickUpNext', () => {
  const es = [event({ id: 'a', start_time: '09:00' }), event({ id: 'b', start_time: '11:00' }), event({ id: 'c', start_time: '14:00' }), event({ id: 'd', start_time: '15:00' })];
  const occs = (ls: Lesson[] = []) => expandOccurrences([], es, ls, '2026-12-01', '2026-12-01');
  const pick = (time: string, ls?: Lesson[]) => pickUpNext(occs(ls), '2026-12-01', time)?.key;
  it('prefers the session in progress, then the latest unlogged one, then the next upcoming', () => {
    expect(pick('11:10')).toBe('b'); // b is on (30 min), a awaits check-in
    expect(pick('12:00')).toBe('b'); // a and b over: latest ended
    expect(pick('08:00')).toBe('a');
  });
  it('skips logged and cancelled sessions and is null when the day is done', () => {
    expect(pick('12:00', [lesson({ event_key: 'b' })])).toBe('a');
    expect(pickUpNext(expandOccurrences([], [event({ status: 'cancelled' })], [], '2026-12-01', '2026-12-01'), '2026-12-01', '08:00')).toBeNull();
    expect(pickUpNext([], '2026-12-01', '08:00')).toBeNull();
  });
});

describe('archived owners', () => {
  const occs = expandOccurrences([slot({ id: 'old', student_id: 'a' }), slot({ id: 'live', student_id: 'b' })], [], [], '2026-12-01', '2026-12-22');

  it('keep the sessions behind today (history) and lose the ones from today on', () => {
    const shown = withoutFutureOfArchived(occs, new Set(['a']), '2026-12-15');
    expect(shown.filter((o) => o.studentId === 'a').map((o) => o.date)).toEqual(['2026-12-01', '2026-12-08']);
  });

  it('never touch other owners', () => {
    expect(withoutFutureOfArchived(occs, new Set(['a']), '2026-12-15').filter((o) => o.studentId === 'b')).toHaveLength(4);
    expect(withoutFutureOfArchived(occs, new Set(), '2026-12-15')).toHaveLength(occs.length);
  });
});
