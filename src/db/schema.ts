/**
 * Lessonbook data model.
 *
 * Every synced table has `id TEXT PRIMARY KEY`, `updated_at` (a hybrid logical clock
 * stamp, see hlc.ts) and `deleted` (0/1 tombstone). Rows are never hard-deleted so
 * deletions replicate. Sync merges row-by-row: the higher `updated_at` wins.
 *
 * Conventions:
 * - Money is integer minor units (cents). Rates are cents per hour, or per lesson when
 *   Settings.billingUnit = 'lesson' (student/group overrides follow the same unit).
 * - Dates are local wall-clock strings: `date` = 'YYYY-MM-DD', times = 'HH:MM'.
 * - Weekdays are ISO: 1 = Monday … 7 = Sunday.
 * - Join rows use deterministic ids (`${a}:${b}`) so two devices adding the same
 *   membership converge on one row.
 * - Every read query must filter `deleted = 0`.
 */

export type ID = string;

interface Synced {
  id: ID;
  updated_at: string;
  deleted: 0 | 1;
}

/** Who pays for a group lesson: the group as a whole (school, centre) or each attending student. */
export type GroupBilling = 'group' | 'per_student';
export type LessonStatus = 'done' | 'cancelled' | 'no_show';
export type AttendanceStatus = 'present' | 'late' | 'absent' | 'excused';
/** How well the homework set in a lesson was done; recorded at the following lesson. */
export type HomeworkStatus = 'done' | 'partial' | 'missed';

export interface Student extends Synced {
  name: string;
  subject: string;
  color: number; // index into theme.palette
  rate_cents: number | null; // null = inherit (group / default)
  guardian_name: string;
  guardian_contact: string; // phone or email of parent/guardian
  contact: string; // student's own phone/email
  notes: string;
  archived: 0 | 1;
  created_at: string; // ISO timestamp
  /** Character JSON (see src/features/avatar); null = derived from the student id. */
  avatar: string | null;
}

export interface Group extends Synced {
  name: string;
  subject: string;
  color: number;
  rate_cents: number | null;
  billing: GroupBilling;
  notes: string;
  archived: 0 | 1;
  created_at: string;
}

/** id = `${group_id}:${student_id}` */
export interface GroupMember extends Synced {
  group_id: ID;
  student_id: ID;
}

/** Exactly one of student_id / group_id is set. */
export interface Lesson extends Synced {
  date: string;
  start_time: string | null;
  duration_min: number;
  student_id: ID | null;
  group_id: ID | null;
  topic: string;
  notes: string;
  homework: string; // homework set in this lesson
  homework_status: HomeworkStatus | null; // filled in at the next lesson
  status: LessonStatus;
  billable: 0 | 1;
  rate_cents: number; // snapshot at log time; per student when group billing = per_student
  created_at: string;
  /** Occurrence this lesson completes (see Occurrence keys on CalendarEvent); null = unscheduled. */
  event_key: string | null;
  /**
   * Lesson-based billing: number of lessons taught, and `rate_cents` is the price PER LESSON
   * (charge = rate_cents × lesson_count). null = hourly: `rate_cents` is per hour.
   */
  lesson_count: number | null;
  /**
   * Group lessons: the group's billing mode when the lesson was logged (snapshot like `rate_cents`, so switching a
   * group's mode never re-prices history). null = individual lesson, or a row synced from an app version that predates
   * the column; readers then fall back to the group's current mode.
   */
  billing: GroupBilling | null;
}

/** id = `${lesson_id}:${student_id}` */
export interface Attendance extends Synced {
  lesson_id: ID;
  student_id: ID;
  status: AttendanceStatus;
}

/** A syllabus/curriculum topic for a student or a group (exactly one set). */
export interface SyllabusItem extends Synced {
  student_id: ID | null;
  group_id: ID | null;
  title: string;
  position: number; // sort key; insert between with midpoint
  covered_on: string | null; // date it was covered
  lesson_id: ID | null; // lesson that covered it
  created_at: string;
}

export interface Assessment extends Synced {
  student_id: ID;
  date: string;
  title: string;
  score: number;
  max_score: number;
  notes: string;
}

/** Money received. Exactly one of student_id / group_id is set (the payer account), except payday payments (method 'payday', id `payday:<date>`): neither. */
export interface Payment extends Synced {
  student_id: ID | null;
  group_id: ID | null;
  date: string;
  amount_cents: number;
  method: string; // free text: cash, transfer, …
  note: string;
}

/** Recurring weekly timetable slot. Exactly one of student_id / group_id is set. */
export interface Slot extends Synced {
  weekday: number; // 1..7
  start_time: string;
  duration_min: number;
  student_id: ID | null;
  group_id: ID | null;
  starts_on: string; // first date the slot applies
  ends_on: string | null;
}

export type EventStatus = 'scheduled' | 'cancelled';

/**
 * A calendar entry that is not plain slot expansion. Two kinds:
 * - One-off session: `slot_id` null, random id. Its occurrence key is its id.
 * - Override of one slot occurrence: `slot_id` set, id = `${slot_id}:${original date}` (deterministic,
 *   so two devices editing the same occurrence converge). It replaces that occurrence wherever its
 *   own `date`/`start_time` say (= reschedule), or hides it with status 'cancelled'.
 *   Its occurrence key is its id. Exactly one of student_id / group_id is set.
 */
export interface CalendarEvent extends Synced {
  slot_id: ID | null;
  date: string;
  start_time: string | null;
  duration_min: number;
  student_id: ID | null;
  group_id: ID | null;
  status: EventStatus;
  note: string;
}

/** Synced key/value; `value` is JSON. Use useSettings()/setSetting() rather than this table. */
export interface SettingRow extends Synced {
  value: string;
}

export interface Rows {
  students: Student;
  groups: Group;
  group_members: GroupMember;
  lessons: Lesson;
  attendance: Attendance;
  syllabus_items: SyllabusItem;
  assessments: Assessment;
  payments: Payment;
  slots: Slot;
  events: CalendarEvent;
  settings: SettingRow;
}
export type TableName = keyof Rows;

/** Columns per table (excluding id/updated_at/deleted). Used for writes and sync snapshots. */
export const COLUMNS: { [T in TableName]: readonly Exclude<keyof Rows[T], keyof Synced>[] } = {
  students: ['name', 'subject', 'color', 'rate_cents', 'guardian_name', 'guardian_contact', 'contact', 'notes', 'archived', 'created_at', 'avatar'],
  groups: ['name', 'subject', 'color', 'rate_cents', 'billing', 'notes', 'archived', 'created_at'],
  group_members: ['group_id', 'student_id'],
  lessons: ['date', 'start_time', 'duration_min', 'student_id', 'group_id', 'topic', 'notes', 'homework', 'homework_status', 'status', 'billable', 'rate_cents', 'created_at', 'event_key', 'lesson_count', 'billing'],
  attendance: ['lesson_id', 'student_id', 'status'],
  syllabus_items: ['student_id', 'group_id', 'title', 'position', 'covered_on', 'lesson_id', 'created_at'],
  assessments: ['student_id', 'date', 'title', 'score', 'max_score', 'notes'],
  payments: ['student_id', 'group_id', 'date', 'amount_cents', 'method', 'note'],
  slots: ['weekday', 'start_time', 'duration_min', 'student_id', 'group_id', 'starts_on', 'ends_on'],
  events: ['slot_id', 'date', 'start_time', 'duration_min', 'student_id', 'group_id', 'status', 'note'],
  settings: ['value'],
};

export const TABLES = Object.keys(COLUMNS) as TableName[];

const SYNC = `id TEXT PRIMARY KEY NOT NULL, updated_at TEXT NOT NULL, deleted INTEGER NOT NULL DEFAULT 0`;

/** Append-only. Index i migrates user_version i -> i+1. Never edit a shipped entry. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE meta (key TEXT PRIMARY KEY NOT NULL, value TEXT NOT NULL);
  CREATE TABLE students (${SYNC}, name TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', color INTEGER NOT NULL DEFAULT 0,
    rate_cents INTEGER, guardian_name TEXT NOT NULL DEFAULT '', guardian_contact TEXT NOT NULL DEFAULT '', contact TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL DEFAULT '');
  CREATE TABLE groups (${SYNC}, name TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL DEFAULT '', color INTEGER NOT NULL DEFAULT 0,
    rate_cents INTEGER, billing TEXT NOT NULL DEFAULT 'group', notes TEXT NOT NULL DEFAULT '', archived INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '');
  CREATE TABLE group_members (${SYNC}, group_id TEXT NOT NULL, student_id TEXT NOT NULL);
  CREATE TABLE lessons (${SYNC}, date TEXT NOT NULL, start_time TEXT, duration_min INTEGER NOT NULL DEFAULT 60,
    student_id TEXT, group_id TEXT, topic TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', homework TEXT NOT NULL DEFAULT '',
    homework_status TEXT, status TEXT NOT NULL DEFAULT 'done', billable INTEGER NOT NULL DEFAULT 1, rate_cents INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL DEFAULT '');
  CREATE TABLE attendance (${SYNC}, lesson_id TEXT NOT NULL, student_id TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'present');
  CREATE TABLE syllabus_items (${SYNC}, student_id TEXT, group_id TEXT, title TEXT NOT NULL DEFAULT '', position REAL NOT NULL DEFAULT 0,
    covered_on TEXT, lesson_id TEXT, created_at TEXT NOT NULL DEFAULT '');
  CREATE TABLE assessments (${SYNC}, student_id TEXT NOT NULL, date TEXT NOT NULL, title TEXT NOT NULL DEFAULT '',
    score REAL NOT NULL DEFAULT 0, max_score REAL NOT NULL DEFAULT 100, notes TEXT NOT NULL DEFAULT '');
  CREATE TABLE payments (${SYNC}, student_id TEXT, group_id TEXT, date TEXT NOT NULL, amount_cents INTEGER NOT NULL DEFAULT 0,
    method TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '');
  CREATE TABLE slots (${SYNC}, weekday INTEGER NOT NULL, start_time TEXT NOT NULL, duration_min INTEGER NOT NULL DEFAULT 60,
    student_id TEXT, group_id TEXT, starts_on TEXT NOT NULL, ends_on TEXT);
  CREATE TABLE settings (${SYNC}, value TEXT NOT NULL DEFAULT 'null');
  CREATE INDEX lessons_date ON lessons(date);
  CREATE INDEX lessons_student ON lessons(student_id, date);
  CREATE INDEX lessons_group ON lessons(group_id, date);
  CREATE INDEX attendance_lesson ON attendance(lesson_id);
  CREATE INDEX syllabus_owner ON syllabus_items(student_id, group_id, position);
  CREATE INDEX payments_date ON payments(date);
  CREATE INDEX members_group ON group_members(group_id);
  `,
  `ALTER TABLE students ADD COLUMN avatar TEXT;`,
  `
  CREATE TABLE events (${SYNC}, slot_id TEXT, date TEXT NOT NULL, start_time TEXT, duration_min INTEGER NOT NULL DEFAULT 60,
    student_id TEXT, group_id TEXT, status TEXT NOT NULL DEFAULT 'scheduled', note TEXT NOT NULL DEFAULT '');
  CREATE INDEX events_date ON events(date);
  ALTER TABLE lessons ADD COLUMN event_key TEXT;
  CREATE INDEX lessons_event ON lessons(event_key);
  `,
  `ALTER TABLE lessons ADD COLUMN lesson_count INTEGER;`,
  // Backfill from the group's current mode: the best truth left for lessons logged before the snapshot existed.
  `
  ALTER TABLE lessons ADD COLUMN billing TEXT;
  UPDATE lessons SET billing = (SELECT g.billing FROM groups g WHERE g.id = lessons.group_id) WHERE group_id IS NOT NULL;
  `,
];
