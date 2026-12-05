/** The hand-computed figures in e2e/snapshot.ts (what the data-integrity spec asserts on screen) must be what the engine computes from the same rows. */
import type { Attendance, CalendarEvent, Group, Lesson, Payment, Slot, Student } from '@/db/schema';
import { accountKey, summarize } from '@/domain/charges';
import { addDays } from '@/domain/dates';
import { rangeOf } from '@/features/money/periods';
import { expandOccurrences } from '@/features/calendar/occurrences';

import { FIGURES, integritySeed } from '../../../../e2e/snapshot';
import { allTime, buildLedger } from '../balance';

// The e2e module set pulls in Playwright through `fixtures`; only the constants are wanted here.
vi.mock('../../../../e2e/fixtures', () => ({ TODAY: '2026-12-04' }));

const seed = integritySeed('en');
const full = <T,>(rows: object[] | undefined, extra: object) => (rows ?? []).map((r) => ({ updated_at: '', deleted: 0, created_at: '', ...extra, ...r })) as T[];
const students = full<Student>(seed.students, { archived: 0, rate_cents: null, avatar: null });
const groups = full<Group>(seed.groups, { archived: 0 });
const lessons = full<Lesson>(seed.lessons, { homework: '', homework_status: null, notes: '', start_time: null });
const members = (seed.group_members ?? []) as { group_id: string; student_id: string }[];
const ledger = buildLedger(lessons, full<Attendance>(seed.attendance, {}), members, full<Payment>(seed.payments, {}), students, groups, 1);

const year = (y: number) => ({ from: `${y}-01-01`, to: `${y}-12-31` });
const ranges = { week: rangeOf('week', '2026-12-04'), december: rangeOf('month', '2026-12-04'), november: rangeOf('month', '2026-11-04'), y2026: year(2026), y2025: year(2025) };

test.each(Object.keys(ranges) as (keyof typeof ranges)[])('%s: earned, received, time and lessons match the hand-computed figures', (period) => {
  const s = summarize(ledger.lessons, ledger.charges, ledger.payments, ranges[period]);
  expect({ earned: s.billedCents, received: s.receivedCents, minutes: s.minutes, lessons: s.lessons }).toEqual(FIGURES[period]);
});

test('every balance, and what is owed overall, matches', () => {
  const all = allTime(ledger);
  const key = (a: { studentId?: string; groupId?: string }) => (a.studentId ?? a.groupId)!;
  expect(Object.fromEntries(all.accounts.map((a) => [key(a.account), a.balanceCents]))).toEqual(FIGURES.balance);
  expect(all.outstandingCents).toBe(FIGURES.outstanding);
  expect(all.accounts.map((a) => accountKey(a.account)).length).toBe(Object.keys(FIGURES.balance).length);
});

test('the bars of the current week sit on the right weekdays', () => {
  for (const [weekday, cents] of Object.entries(FIGURES.weekBars)) {
    const day = addDays('2026-11-29', Number(weekday));
    const earned = lessons.filter((l) => l.date === day).reduce((sum, l) => sum + ledger.charges[l.id].reduce((s, c) => s + c.cents, 0), 0);
    expect(earned, day).toBe(cents);
  }
});

test('the calendar the spec reads: sessions of this week and next, with what completes what', () => {
  const slots = full<Slot>(seed.slots, {});
  const events = full<CalendarEvent>(seed.events, {});
  const week = expandOccurrences(slots, events, lessons, '2026-11-30', '2026-12-06');
  expect(week.filter((o) => o.lesson).map((o) => `${o.date} ${o.studentId ?? o.groupId} ${o.lesson!.id}`)).toEqual([
    '2026-11-30 s-ece l-ece-nov30',
    '2026-12-04 s-can l-can-block',
  ]);
  const next = expandOccurrences(slots, events, lessons, '2026-12-07', '2026-12-13');
  expect(next.map((o) => `${o.date} ${o.studentId ?? o.groupId} ${o.startTime} ${o.status}`)).toEqual([
    '2026-12-08 s-ece 17:30 scheduled',
    '2026-12-11 s-can 08:00 scheduled',
    '2026-12-11 s-ali 14:00 cancelled',
    '2026-12-11 g-9a 17:00 scheduled',
  ]);
});
