import type { AttendanceStatus, Lesson, Slot } from '@/db/schema';
import { addDays, fromISODate, isoWeekday, toISODate, today } from '@/domain/dates';
import { amountCents } from '@/domain/money';

const p2 = (n: number) => String(n).padStart(2, '0');

/** Lenient 'HH:MM' parser: "9", "930", "9.30", "09:30" → "09:30"; null when not a time. */
export function parseTime(input: string): string | null {
  const m = /^(\d{1,2})(?:[:.h]?(\d{2}))?$/.exec(input.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  return h < 24 && min < 60 ? `${p2(h)}:${p2(min)}` : null;
}

/** True for a real calendar date written 'YYYY-MM-DD'. */
export function isValidDate(s: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && toISODate(fromISODate(s)) === s;
}

/** `date` route param: a real date, 'yesterday', or anything else → today. */
export function dateParam(p: string | undefined): string {
  if (p && isValidDate(p)) return p;
  return p === 'yesterday' ? addDays(today(), -1) : today();
}

/** Slots that apply on `date`, ordered by start time. */
export function slotsOn(slots: Slot[], date: string): Slot[] {
  const weekday = isoWeekday(date);
  return slots
    .filter((s) => s.weekday === weekday && s.starts_on <= date && (s.ends_on === null || s.ends_on >= date))
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}

export interface AgendaItem {
  key: string;
  time: string | null;
  durationMin: number;
  studentId: string | null;
  groupId: string | null;
  slot?: Slot;
  /** Set once the slot (or an unscheduled lesson) has been logged. */
  lesson?: Lesson;
}

type Owned = { student_id: string | null; group_id: string | null };
const sameOwner = (a: Owned, b: Owned) => a.student_id === b.student_id && a.group_id === b.group_id;

/** The day's schedule: each slot paired with its logged lesson, plus unscheduled lessons, by time. */
export function agendaFor(slots: Slot[], lessons: Lesson[], date: string): AgendaItem[] {
  const rest = lessons.filter((l) => l.date === date);
  const items: AgendaItem[] = slotsOn(slots, date).map((slot) => {
    let i = rest.findIndex((l) => sameOwner(l, slot) && l.start_time === slot.start_time);
    if (i < 0) i = rest.findIndex((l) => sameOwner(l, slot));
    const lesson = i < 0 ? undefined : rest.splice(i, 1)[0];
    return {
      key: slot.id,
      time: lesson?.start_time ?? slot.start_time,
      durationMin: lesson?.duration_min ?? slot.duration_min,
      studentId: slot.student_id,
      groupId: slot.group_id,
      slot,
      lesson,
    };
  });
  for (const lesson of rest) {
    items.push({ key: lesson.id, time: lesson.start_time, durationMin: lesson.duration_min, studentId: lesson.student_id, groupId: lesson.group_id, lesson });
  }
  return items.sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
}

/** What a lesson earns: hourly rate × duration, × headcount for per-student group billing. */
export const lessonCents = (rateCents: number, durationMin: number, headcount = 1) => amountCents(rateCents, durationMin) * headcount;

/** Taught lessons, minutes and earnings; cancelled lessons are ignored, no-shows only earn when billable. */
export function weekSummary(lessons: Lesson[], headcount: (l: Lesson) => number) {
  let count = 0;
  let minutes = 0;
  let cents = 0;
  for (const l of lessons) {
    if (l.status === 'cancelled') continue;
    if (l.status === 'done') {
      count++;
      minutes += l.duration_min;
    }
    if (l.billable) cents += lessonCents(l.rate_cents, l.duration_min, headcount(l));
  }
  return { count, minutes, cents };
}

const ATTENDANCE_ORDER: AttendanceStatus[] = ['present', 'late', 'absent', 'excused'];
export const nextAttendance = (s: AttendanceStatus): AttendanceStatus => ATTENDANCE_ORDER[(ATTENDANCE_ORDER.indexOf(s) + 1) % ATTENDANCE_ORDER.length];
export const attended = (s: AttendanceStatus) => s === 'present' || s === 'late';

/** Rate field text → cents; empty means unpaid, junk keeps `fallback`. */
export function rateFromText(text: string, parse: (s: string) => number | null, fallback: number): number {
  return text.trim() === '' ? 0 : (parse(text) ?? fallback);
}

export const clip = (s: string, max = 34) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);
