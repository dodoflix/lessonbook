import type { AttendanceStatus, Lesson } from '@/db/schema';
import { addDays, fromISODate, toISODate, today } from '@/domain/dates';
import type { Occurrence } from '@/features/calendar/occurrences';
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

export interface AgendaItem {
  key: string;
  time: string | null;
  durationMin: number;
  studentId: string | null;
  groupId: string | null;
  /** Planned session (from the calendar engine); absent for a lesson logged without one. */
  occurrence?: Occurrence;
  /** Set once the session (or an unscheduled lesson) has been logged. */
  lesson?: Lesson;
}

/** The day's schedule: the calendar's sessions (with their lessons) plus unscheduled lessons, by time. */
export function agendaFor(occurrences: Occurrence[], lessons: Lesson[], date: string): AgendaItem[] {
  const linked = new Set(occurrences.map((o) => o.lessonId));
  const items: AgendaItem[] = occurrences
    .filter((o) => o.date === date)
    .map((o) => ({
      key: o.key,
      time: o.lesson?.start_time ?? o.startTime,
      durationMin: o.lesson?.duration_min ?? o.durationMin,
      studentId: o.studentId,
      groupId: o.groupId,
      occurrence: o,
      lesson: o.lesson ?? undefined,
    }));
  for (const l of lessons) {
    if (l.date === date && !linked.has(l.id)) items.push({ key: l.id, time: l.start_time, durationMin: l.duration_min, studentId: l.student_id, groupId: l.group_id, lesson: l });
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

/**
 * Lesson id for completing a scheduled occurrence. Deterministic, so completing the same session on
 * two devices before they sync yields one lesson (and one charge) instead of a duplicate.
 */
export function completionLessonId(eventKey: string): string {
  return `occ:${eventKey}`;
}
