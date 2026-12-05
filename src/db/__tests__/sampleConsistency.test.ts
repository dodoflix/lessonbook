import type { Attendance, CalendarEvent, Lesson, Payment, Slot, SyllabusItem } from '../schema';
import { addDays, isoWeekday } from '@/domain/dates';
import { allTime, loadLedger } from '@/features/money/balance';
import { expandOccurrences } from '@/features/calendar/occurrences';

import { query } from '../db';
import { loadSampleData } from '../sample';
import { resetDb } from './memoryDb';

// vi.mock is hoisted above static imports, hence the dynamic import.
vi.mock('../db', async () => (await import('./memoryDb')).dbMock);

// The sample is relative to today, so it must hold together on every weekday (the amounts depend on how many lessons fell where).
const DAYS = Array.from({ length: 14 }, (_, i) => `2026-12-${String(1 + i).padStart(2, '0')}`);

beforeAll(() => vi.useFakeTimers({ toFake: ['Date'] }));
afterAll(() => vi.useRealTimers());

describe.each(DAYS)('sample data loaded on %s', (day) => {
  const load = async () => {
    vi.setSystemTime(new Date(`${day}T10:00:00`));
    resetDb();
    await loadSampleData();
  };

  it('settles up: fully paid students owe exactly nothing (never "credit"), nobody overpaid, one student owes it all', async () => {
    await load();
    const ledger = await loadLedger(1);
    const accounts = allTime(ledger).accounts;
    for (const a of accounts) {
      expect(a.balanceCents, a.account.studentId ?? a.account.groupId).toBeGreaterThanOrEqual(0);
      expect(a.totalReceivedCents).toBeLessThanOrEqual(a.totalBilledCents);
    }
    const by = (id: string) => accounts.find((a) => (a.account.studentId ?? a.account.groupId) === id)!;
    for (const paidUp of ['sample-student-0', 'sample-student-2', 'sample-student-5']) expect(by(paidUp).balanceCents, paidUp).toBe(0);
    expect(by('sample-student-3').totalReceivedCents).toBe(0);
    expect(by('sample-student-3').balanceCents).toBeGreaterThan(0);
  });

  it('keeps its history in the past and complete: every lesson is dated before today, every past session of the timetable has its lesson', async () => {
    await load();
    const lessons = await query<Lesson>('SELECT * FROM lessons WHERE deleted = 0');
    expect(lessons.length).toBeGreaterThan(30);
    expect(lessons.every((l) => l.date < day && l.date >= addDays(day, -35))).toBe(true);
    expect(lessons.every((l) => l.start_time && l.duration_min > 0 && (l.student_id === null) !== (l.group_id === null))).toBe(true);
    expect(lessons.filter((l) => l.status === 'cancelled').every((l) => l.billable === 0)).toBe(true);

    const slots = await query<Slot>('SELECT * FROM slots WHERE deleted = 0');
    const events = await query<CalendarEvent>('SELECT * FROM events WHERE deleted = 0');
    const past = expandOccurrences(slots, events, lessons, addDays(day, -60), addDays(day, -1));
    expect(past.length).toBe(lessons.length);
    expect(past.filter((o) => !o.lesson), 'sessions that look unlogged').toEqual([]);
    expect(slots.every((s) => isoWeekday(s.starts_on) >= 1 && s.starts_on >= addDays(day, -35))).toBe(true);
  });

  it('records attendance only for group lessons, matching how each lesson went', async () => {
    await load();
    const lessons = new Map((await query<Lesson>('SELECT * FROM lessons WHERE deleted = 0')).map((l) => [l.id, l]));
    for (const a of await query<Attendance>('SELECT * FROM attendance WHERE deleted = 0')) {
      const l = lessons.get(a.lesson_id)!;
      expect(l.group_id, a.id).not.toBeNull();
      if (l.status === 'no_show') expect(a.status).toBe('absent');
      if (l.status === 'cancelled') expect(a.status).toBe('excused');
    }
  });

  it('covers a syllabus topic only with a lesson that was held, on that lesson’s date', async () => {
    await load();
    const lessons = new Map((await query<Lesson>('SELECT * FROM lessons WHERE deleted = 0')).map((l) => [l.id, l]));
    const covered = (await query<SyllabusItem>('SELECT * FROM syllabus_items WHERE deleted = 0')).filter((i) => i.covered_on);
    expect(covered.length).toBeGreaterThan(0);
    for (const i of covered) {
      const l = lessons.get(i.lesson_id!)!;
      expect(l, i.title).toBeDefined();
      expect([l.status, l.date, l.student_id ?? l.group_id]).toEqual(['done', i.covered_on, i.student_id ?? i.group_id]);
    }
  });

  it('dates payments and scores in the past, inside the history', async () => {
    await load();
    for (const p of await query<Payment>('SELECT * FROM payments WHERE deleted = 0')) expect(p.date <= day && p.date >= addDays(day, -35), p.id).toBe(true);
    for (const a of await query<{ date: string; score: number; max_score: number }>('SELECT * FROM assessments WHERE deleted = 0')) {
      expect(a.date <= day).toBe(true);
      expect(a.score).toBeLessThanOrEqual(a.max_score);
    }
  });
});
