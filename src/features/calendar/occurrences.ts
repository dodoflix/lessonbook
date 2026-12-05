/**
 * Occurrence engine: expands weekly `slots`, per-occurrence overrides and one-off `events` into the
 * concrete sessions of a date range, and joins each with the lesson that completed it.
 *
 * Rules (all dates 'YYYY-MM-DD', date math via dates.ts so DST never shifts a day):
 * - A slot yields a session on every date D in range with isoWeekday(D) = weekday and starts_on ≤ D ≤ ends_on.
 * - An override event `${slot}:${originalDate}` replaces that generated session: it shows at its own
 *   date/time (reschedule) or as 'cancelled'. It is only valid while the original date is inside the
 *   slot's window, so ending a series also retires its future overrides.
 * - Overrides of deleted slots and deleted rows are ignored; one-offs (slot_id null) show on their date.
 * - A lesson completes a session when its `event_key` equals the session key. Lessons logged without a
 *   key (quick log, imported/sample history) complete an unlinked session of the same owner and date.
 * - A lesson no session claims (ad hoc: logged from the Log FAB on a day without a matching session) is
 *   shown by `adHocOccurrences` as a session-shaped item that carries its lesson.
 */
import { query, useQuery } from '@/db/db';
import type { CalendarEvent, Lesson, Slot } from '@/db/schema';
import { addDays, isoWeekday, today } from '@/domain/dates';

export interface Occurrence {
  key: string; // `${slotId}:${originalDate}` or one-off event id
  slotId: string | null;
  eventId: string | null; // override / one-off row id when present
  date: string;
  startTime: string | null;
  durationMin: number;
  studentId: string | null;
  groupId: string | null;
  status: 'scheduled' | 'cancelled';
  lessonId: string | null; // lesson with event_key = key (completed)
  /** The completing lesson itself (its status tells done / no-show / cancelled). */
  lesson: Lesson | null;
}

type Owned = { student_id: string | null; group_id: string | null };
const sameOwner = (a: Owned, o: { studentId: string | null; groupId: string | null }) => a.student_id === o.studentId && a.group_id === o.groupId;

/** Original date of a series session key (`${slotId}:${date}`); one-off keys are not dates. */
export const originalDate = (key: string) => key.slice(key.lastIndexOf(':') + 1);

export const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const hhmm = (min: number) => `${String(Math.floor(min / 60) % 24).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** End time 'HH:MM' (wraps past midnight). */
export const endTimeOf = (start: string, durationMin: number) => hhmm(minutes(start) + durationMin);

const byTime = (a: Occurrence, b: Occurrence) =>
  a.date.localeCompare(b.date) || (a.startTime ?? '99:99').localeCompare(b.startTime ?? '99:99') || a.key.localeCompare(b.key);

export function expandOccurrences(slots: Slot[], events: CalendarEvent[], lessons: Lesson[], from: string, to: string): Occurrence[] {
  const out: Occurrence[] = [];
  const liveSlots = new Map(slots.filter((s) => !s.deleted).map((s) => [s.id, s]));
  const overrides = new Map<string, CalendarEvent>();
  for (const e of events) if (!e.deleted && e.slot_id) overrides.set(e.id, e);

  const make = (o: Omit<Occurrence, 'lessonId' | 'lesson'>): Occurrence => ({ ...o, lessonId: null, lesson: null });
  const inWindow = (s: Slot, d: string) => s.starts_on <= d && (s.ends_on === null || d <= s.ends_on);

  for (const s of liveSlots.values()) {
    const lo = s.starts_on > from ? s.starts_on : from;
    const hi = s.ends_on !== null && s.ends_on < to ? s.ends_on : to;
    for (let d = addDays(lo, (s.weekday - isoWeekday(lo) + 7) % 7); d <= hi; d = addDays(d, 7)) {
      const key = `${s.id}:${d}`;
      if (overrides.has(key)) continue; // replaced; emitted below at its own date
      out.push(make({ key, slotId: s.id, eventId: null, date: d, startTime: s.start_time, durationMin: s.duration_min, studentId: s.student_id, groupId: s.group_id, status: 'scheduled' }));
    }
  }

  for (const e of events) {
    if (e.deleted || e.date < from || e.date > to) continue;
    if (e.slot_id) {
      const s = liveSlots.get(e.slot_id);
      const orig = originalDate(e.id);
      if (!s || e.id !== `${s.id}:${orig}` || isoWeekday(orig) !== s.weekday || !inWindow(s, orig)) continue;
      out.push(make({ key: e.id, slotId: s.id, eventId: e.id, date: e.date, startTime: e.start_time ?? s.start_time, durationMin: e.duration_min, studentId: e.student_id, groupId: e.group_id, status: e.status }));
    } else {
      out.push(make({ key: e.id, slotId: null, eventId: e.id, date: e.date, startTime: e.start_time, durationMin: e.duration_min, studentId: e.student_id, groupId: e.group_id, status: e.status }));
    }
  }

  // Link lessons: by key first, then unkeyed or stale-keyed lessons by owner + date (same start time preferred).
  const live = lessons.filter((l) => !l.deleted);
  // A key that matches no session in range is stale (its series was edited since): such a lesson
  // is matched by owner + date like an unkeyed one, so the session it completed stays completed.
  const keys = new Set(out.map((o) => o.key));
  const byKey = new Map<string, Lesson>();
  for (const l of live) if (l.event_key && keys.has(l.event_key) && !byKey.has(l.event_key)) byKey.set(l.event_key, l);
  const loose = live.filter((l) => !l.event_key || !keys.has(l.event_key));
  for (const o of out) {
    let l = byKey.get(o.key) ?? null;
    if (!l && o.status === 'scheduled') {
      const same = loose.filter((x) => x.date === o.date && sameOwner(x, o));
      l = same.find((x) => x.start_time === o.startTime) ?? same[0] ?? null;
      if (l) loose.splice(loose.indexOf(l), 1);
    }
    if (l) {
      o.lesson = l;
      o.lessonId = l.id;
    }
  }
  return out.sort(byTime);
}

/** A session-shaped item for a lesson that completes no session; it has no slot and no event row. */
export const isAdHoc = (o: Occurrence) => !o.slotId && !o.eventId;

/** Live lessons dated in [from, to] that none of `occs` claimed. `occs` must be expanded from the same `lessons` window. */
export function adHocOccurrences(occs: Occurrence[], lessons: Lesson[], from: string, to: string): Occurrence[] {
  const claimed = new Set(occs.map((o) => o.lessonId));
  return lessons
    .filter((l) => !l.deleted && l.date >= from && l.date <= to && !claimed.has(l.id))
    .map((l): Occurrence => ({ key: l.id, slotId: null, eventId: null, date: l.date, startTime: l.start_time, durationMin: l.duration_min, studentId: l.student_id, groupId: l.group_id, status: 'scheduled', lessonId: l.id, lesson: l }));
}

/** Keys of scheduled sessions whose time ranges overlap another scheduled session on the same date. */
export function findConflicts(occs: Occurrence[]): Set<string> {
  const hits = new Set<string>();
  const live = occs
    .filter((o) => o.status === 'scheduled' && o.startTime && o.lesson?.status !== 'cancelled')
    .map((o) => ({ key: o.key, date: o.date, start: minutes(o.startTime!), end: minutes(o.startTime!) + o.durationMin }))
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  for (let i = 0; i < live.length; i++) {
    for (let j = i + 1; j < live.length && live[j].date === live[i].date && live[j].start < live[i].end; j++) {
      hits.add(live[i].key);
      hits.add(live[j].key);
    }
  }
  return hits;
}

/** 'upcoming' | 'now' (in progress) | 'checkin' (over, not logged) | 'done' | 'no_show' | 'cancelled'. */
export type OccurrenceState = 'upcoming' | 'now' | 'checkin' | 'done' | 'no_show' | 'cancelled';

/** A logged lesson is what happened (and what was billed), so its status wins even over a cancellation recorded on another device. */
export function occurrenceState(o: Occurrence, nowDate: string, nowTime: string): OccurrenceState {
  if (o.lesson) return o.lesson.status === 'cancelled' ? 'cancelled' : o.lesson.status === 'no_show' ? 'no_show' : 'done';
  if (o.status === 'cancelled') return 'cancelled';
  if (o.date !== nowDate) return o.date < nowDate ? 'checkin' : 'upcoming';
  if (!o.startTime) return 'now';
  const now = minutes(nowTime);
  const start = minutes(o.startTime);
  return now < start ? 'upcoming' : now < start + o.durationMin ? 'now' : 'checkin';
}

/** The session Today should focus on: in progress, else the latest one awaiting check-in, else the next upcoming. */
export function pickUpNext(occs: Occurrence[], nowDate: string, nowTime: string): Occurrence | null {
  const todays = occs.filter((o) => o.date === nowDate).map((o) => ({ o, s: occurrenceState(o, nowDate, nowTime) }));
  const of = (state: OccurrenceState) => todays.filter((x) => x.s === state).map((x) => x.o);
  return of('now')[0] ?? of('checkin').pop() ?? of('upcoming')[0] ?? null;
}

// ---- data access -----------------------------------------------------------

// Sessions of deleted students/groups are hidden everywhere; archived ones keep their past (see `withoutFutureOfArchived`).
const OWNER_OK = `(student_id IN (SELECT id FROM students WHERE deleted = 0) OR group_id IN (SELECT id FROM groups WHERE deleted = 0))`;
const ARCHIVED_SQL = `SELECT id FROM students WHERE deleted = 0 AND archived = 1 UNION ALL SELECT id FROM groups WHERE deleted = 0 AND archived = 1`;

/** An archived student or group keeps the sessions already behind it (history, still listed) but has none from `nowDate` on, whatever slots it still has. */
export const withoutFutureOfArchived = (occs: Occurrence[], archived: ReadonlySet<string>, nowDate: string) =>
  occs.filter((o) => o.date < nowDate || !archived.has((o.studentId ?? o.groupId)!));
const archivedIds = (rows: { id: string }[]) => new Set(rows.map((r) => r.id));
const SLOTS_SQL = `SELECT * FROM slots WHERE deleted = 0 AND ${OWNER_OK}`;
// Original date of a series override is the tail of its id (so a session moved into or out of range still counts).
const EVENTS_SQL = `SELECT * FROM events WHERE deleted = 0 AND ${OWNER_OK} AND (date BETWEEN ?1 AND ?2 OR (slot_id IS NOT NULL AND substr(id, -10) BETWEEN ?1 AND ?2))`;
// Lessons by their own date, by the original date of their key, or by a one-off/override whose own date is in range.
const LESSONS_SQL = `SELECT * FROM lessons WHERE deleted = 0 AND (date BETWEEN ?1 AND ?2 OR substr(event_key, -10) BETWEEN ?1 AND ?2
  OR event_key IN (SELECT id FROM events WHERE deleted = 0 AND date BETWEEN ?1 AND ?2))`;

const loadRows = (from: string, to: string) =>
  Promise.all([query<Slot>(SLOTS_SQL), query<CalendarEvent>(EVENTS_SQL, [from, to]), query<Lesson>(LESSONS_SQL, [from, to]), query<{ id: string }>(ARCHIVED_SQL)]);

export async function loadOccurrences(from: string, to: string): Promise<Occurrence[]> {
  const [slots, events, lessons, archived] = await loadRows(from, to);
  return withoutFutureOfArchived(expandOccurrences(slots, events, lessons, from, to), archivedIds(archived), today());
}

/** What the Calendar shows: `occs` are the scheduled sessions, `items` those plus ad hoc lessons, by date and time. */
export async function loadCalendar(from: string, to: string): Promise<{ occs: Occurrence[]; items: Occurrence[] }> {
  const [slots, events, lessons, archived] = await loadRows(from, to);
  const occs = withoutFutureOfArchived(expandOccurrences(slots, events, lessons, from, to), archivedIds(archived), today());
  return { occs, items: [...occs, ...adHocOccurrences(occs, lessons, from, to)].sort(byTime) };
}

/** Live occurrences of [from, to]; undefined while loading. */
export function useOccurrences(from: string, to: string): Occurrence[] | undefined {
  const slots = useQuery<Slot>(SLOTS_SQL);
  const events = useQuery<CalendarEvent>(EVENTS_SQL, [from, to]);
  const lessons = useQuery<Lesson>(LESSONS_SQL, [from, to]);
  const archived = useQuery<{ id: string }>(ARCHIVED_SQL);
  return slots && events && lessons && archived ? withoutFutureOfArchived(expandOccurrences(slots, events, lessons, from, to), archivedIds(archived), today()) : undefined;
}

/** Date window that contains a session whether or not it was moved: its original and shown dates. */
const rangeFor = (key: string, hint: string): [string, string] => {
  const orig = originalDate(key);
  const dates = [hint, /^\d{4}-\d{2}-\d{2}$/.test(orig) ? orig : hint].sort();
  return [dates[0], dates[1]];
};

/** Live single session by key; `date` is the date it is shown on (defaults to today). null = gone. */
export function useOccurrence(key: string | undefined, date?: string): Occurrence | null | undefined {
  const [from, to] = rangeFor(key ?? '', date ?? today());
  const occs = useOccurrences(from, to);
  return key ? occs && (occs.find((o) => o.key === key) ?? null) : null;
}

/** Live next open (not cancelled, not logged) sessions of one student/group from today, soonest first. */
export function useUpcoming(ownerId: string, limit: number, horizonDays = 120): Occurrence[] | undefined {
  const from = today();
  const occs = useOccurrences(from, addDays(from, horizonDays));
  return occs?.filter((o) => o.status === 'scheduled' && !o.lesson && (o.studentId ?? o.groupId) === ownerId).slice(0, limit);
}
