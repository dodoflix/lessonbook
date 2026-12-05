import type { AttendanceStatus, Lesson } from '@/db/schema';
import { addDays, fromISODate, isoWeekday, toISODate, today } from '@/domain/dates';
import type { Occurrence } from '@/features/calendar/occurrences';
import type { Charge } from '@/domain/charges';
import { lessonsIn } from '@/domain/money';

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

/** Taught lessons, minutes and earnings of `lessons`; `charges` (lesson id → lessonCharges) says what each earned, so Today and Earnings bill identically. */
export function weekSummary(lessons: Lesson[], charges: Record<string, Charge[]>) {
  let count = 0;
  let minutes = 0;
  let cents = 0;
  for (const l of lessons) {
    if (l.status === 'done') {
      count += lessonsIn(l);
      minutes += l.duration_min;
    }
    for (const c of charges[l.id] ?? []) cents += c.cents;
  }
  return { count, minutes, cents };
}

const ATTENDANCE_ORDER: AttendanceStatus[] = ['present', 'late', 'absent', 'excused'];
export const nextAttendance = (s: AttendanceStatus): AttendanceStatus => ATTENDANCE_ORDER[(ATTENDANCE_ORDER.indexOf(s) + 1) % ATTENDANCE_ORDER.length];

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

/** What saving the Log sheet writes: a lesson, a planned one-off session, a weekly series, or a lesson plus the series it starts. */
export type SaveKind = 'lesson' | 'event' | 'series' | 'lesson+series';

/** Anything dated after `now` (today counts once its time has not come yet) is planned, not logged; editing or completing a session is always a lesson. */
export function saveKind(d: { editing: boolean; date: string; time: string; repeat: boolean }, now: { date: string; time: string }): SaveKind {
  if (d.editing) return 'lesson';
  const planned = d.date > now.date || (d.date === now.date && d.time !== '' && d.time > now.time);
  return d.repeat ? (planned ? 'series' : 'lesson+series') : planned ? 'event' : 'lesson';
}

/** Key of the series session on `date` (the lesson that starts a series completes it), if a created slot meets that weekday. */
export function seriesSessionKey(slotIds: Map<number, string>, date: string): string | undefined {
  const id = slotIds.get(isoWeekday(date));
  return id && `${id}:${date}`;
}
