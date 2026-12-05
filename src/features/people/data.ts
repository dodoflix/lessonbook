/** Queries and lifecycle writes (archive, restore, guarded delete) for students, groups and their progress records. */
import { useSyncExternalStore } from 'react';

import { query, remove, run, save, subscribe, transaction, useFirst, useQuery } from '@/db/db';
import { now } from '@/db/hlc';
import type { Assessment, AttendanceStatus, Group, Lesson, LessonStatus, Slot, Student, SyllabusItem, TableName } from '@/db/schema';
import { today } from '@/domain/dates';
import { endSeriesFrom } from '@/features/calendar/actions';
import { compareNames } from '@/i18n/search';
import type { FaceMember } from '@/ui/groupFaces';

/** Student or group account/owner. */
export type Owner = { studentId: string } | { groupId: string };
export const ownerColumn = (o: Owner) => ('studentId' in o ? 'student_id' : 'group_id');
export const ownerId = (o: Owner) => ('studentId' in o ? o.studentId : o.groupId);

/** A lesson with this student's attendance row (group lessons) joined in. */
export type StudentLesson = Lesson & { att: AttendanceStatus | null };

const ORDER = `ORDER BY l.date DESC, COALESCE(l.start_time, '') DESC`;

export const useStudent = (id: string) => useFirst<Student>('SELECT * FROM students WHERE id = ? AND deleted = 0', [id]);
export const useGroup = (id: string) => useFirst<Group>('SELECT * FROM groups WHERE id = ? AND deleted = 0', [id]);

/** The student's own lessons plus group lessons they have an attendance row for, newest first. */
export const useStudentLessons = (studentId: string) =>
  useQuery<StudentLesson>(
    `SELECT l.*, a.status AS att FROM lessons l
     LEFT JOIN attendance a ON a.lesson_id = l.id AND a.student_id = ? AND a.deleted = 0
     WHERE l.deleted = 0 AND (l.student_id = ? OR a.id IS NOT NULL) ${ORDER}`,
    [studentId, studentId],
  );

export const useGroupLessons = (groupId: string) =>
  useQuery<Lesson>(`SELECT l.* FROM lessons l WHERE l.deleted = 0 AND l.group_id = ? ${ORDER}`, [groupId]);

export const useGroupMembers = (groupId: string) => {
  const rows = useQuery<Student>(
    `SELECT s.* FROM group_members m JOIN students s ON s.id = m.student_id AND s.deleted = 0
     WHERE m.group_id = ? AND m.deleted = 0`,
    [groupId],
  );
  return rows && [...rows].sort((a, b) => compareNames(a.name, b.name));
};

// Every group's faces from one shared live query, so a list of group avatars costs one read, not one per row.
const NO_FACES: readonly FaceMember[] = [];
let faces: Map<string, FaceMember[]> | undefined;
let signature = '';
const watchers = new Set<() => void>();
let stopWatching: (() => void) | undefined;

async function loadFaces() {
  const rows = await query<FaceMember & { group_id: string }>(
    `SELECT m.group_id, s.id AS seed, s.name, s.avatar, s.color FROM group_members m
     JOIN students s ON s.id = m.student_id AND s.deleted = 0 WHERE m.deleted = 0`,
  ).catch(() => undefined); // closed database: the next change reloads
  if (!rows) return;
  const next = JSON.stringify(rows);
  if (next === signature) return;
  signature = next;
  const byGroup = new Map<string, FaceMember[]>();
  for (const { group_id, ...member } of rows.sort((a, b) => compareNames(a.name, b.name))) {
    const list = byGroup.get(group_id);
    if (list) list.push(member);
    else byGroup.set(group_id, [member]);
  }
  faces = byGroup;
  watchers.forEach((fn) => fn());
}

function watchFaces(fn: () => void) {
  watchers.add(fn);
  if (watchers.size === 1) {
    stopWatching = subscribe(loadFaces);
    void loadFaces();
  }
  return () => {
    watchers.delete(fn);
    if (!watchers.size) stopWatching?.();
  };
}

/** A group's members as avatar faces (name order), for `<OwnerAvatar>`; empty until loaded. */
export const useGroupFaces = (groupId: string) => useSyncExternalStore(watchFaces, () => faces)?.get(groupId) ?? NO_FACES;

/** Attendance rows of a group's lessons, each with its lesson's status and `lesson_count`, so member stats read like the student's own page. */
export const useGroupAttendance = (groupId: string) =>
  useQuery<{ student_id: string; att: AttendanceStatus; status: LessonStatus; lesson_count: number | null }>(
    `SELECT a.student_id, a.status AS att, l.status, l.lesson_count FROM attendance a JOIN lessons l ON l.id = a.lesson_id AND l.deleted = 0
     WHERE l.group_id = ? AND l.status != 'cancelled' AND a.deleted = 0`,
    [groupId],
  );

export const useSyllabus = (owner: Owner) =>
  useQuery<SyllabusItem>(`SELECT * FROM syllabus_items WHERE deleted = 0 AND ${ownerColumn(owner)} = ? ORDER BY position`, [ownerId(owner)]);

export const useAssessments = (studentId: string) =>
  useQuery<Assessment>('SELECT * FROM assessments WHERE deleted = 0 AND student_id = ? ORDER BY date DESC, updated_at DESC', [studentId]);

async function tombstone(table: TableName, where: string, id: string) {
  await run(`UPDATE ${table} SET deleted = 1, updated_at = ? WHERE ${where} AND deleted = 0`, [now(), id]);
}

/** What a student or group has accumulated; any of it means deleting would rewrite money or attendance history. */
export interface History {
  lessons: number;
  payments: number;
  attendance: number;
  assessments: number;
  syllabus: number;
}
export const hasHistory = (h: History) => Object.values(h).some((n) => n > 0);

const count = (table: string, where: string) => `(SELECT COUNT(*) FROM ${table} WHERE deleted = 0 AND ${where})`;
const HISTORY_SQL = {
  student: `SELECT ${count('lessons', 'student_id = ?1')} AS lessons, ${count('payments', 'student_id = ?1')} AS payments, ${count('attendance', 'student_id = ?1')} AS attendance,
    ${count('assessments', 'student_id = ?1')} AS assessments, ${count('syllabus_items', 'student_id = ?1')} AS syllabus`,
  group: `SELECT ${count('lessons', 'group_id = ?1')} AS lessons, ${count('payments', 'group_id = ?1')} AS payments,
    ${count('attendance', 'lesson_id IN (SELECT id FROM lessons WHERE deleted = 0 AND group_id = ?1)')} AS attendance, 0 AS assessments, ${count('syllabus_items', 'group_id = ?1')} AS syllabus`,
};
const historySql = (o: Owner) => HISTORY_SQL['studentId' in o ? 'student' : 'group'];

/** Live: does this student or group have lessons, payments, attendance, scores or syllabus? undefined while loading. */
export function useHasHistory(owner: Owner): boolean | undefined {
  const rows = useQuery<History>(historySql(owner), [ownerId(owner)]);
  return rows && hasHistory(rows[0]);
}

async function assertUnused(owner: Owner) {
  const [h] = await query<History>(historySql(owner), [ownerId(owner)]);
  if (hasHistory(h)) throw new Error('has history: archive instead');
}

/** Soft-delete a student who has no history (throws otherwise: archive them). Their schedule and group memberships go with them. */
export const deleteStudent = async (id: string) => {
  await assertUnused({ studentId: id });
  await transaction(async () => {
    for (const table of ['slots', 'group_members'] as const) await tombstone(table, 'student_id = ?', id);
    await remove('students', id);
  });
};

/** Soft-delete a group that has no history (throws otherwise: archive it). Its schedule and memberships go with it. */
export const deleteGroup = async (id: string) => {
  await assertUnused({ groupId: id });
  await transaction(async () => {
    for (const table of ['slots', 'group_members'] as const) await tombstone(table, 'group_id = ?', id);
    await remove('groups', id);
  });
};

/** End the owner's schedule from `from` on: weekly series stop (earlier sessions stay), later one-offs and moved sessions that no lesson claims are removed. */
async function endSchedule(owner: Owner, from: string) {
  const col = ownerColumn(owner);
  const slots = await query<Slot>(`SELECT * FROM slots WHERE deleted = 0 AND ${col} = ? AND (ends_on IS NULL OR ends_on >= ?)`, [ownerId(owner), from]);
  for (const s of slots) await endSeriesFrom(s.id, from);
  const events = await query<{ id: string }>(
    `SELECT e.id FROM events e WHERE e.deleted = 0 AND e.${col} = ? AND e.date >= ? AND NOT EXISTS (SELECT 1 FROM lessons l WHERE l.deleted = 0 AND l.event_key = e.id)`,
    [ownerId(owner), from],
  );
  for (const e of events) await remove('events', e.id);
}

/** Archive: hidden from pickers and the future calendar; lessons, payments, attendance, scores and syllabus stay untouched. */
export const archiveStudent = async (id: string, from = today()) => {
  await endSchedule({ studentId: id }, from);
  await save('students', { id, archived: 1 });
};
export const archiveGroup = async (id: string, from = today()) => {
  await endSchedule({ groupId: id }, from);
  await save('groups', { id, archived: 1 });
};

/** Selectable again; the schedule stays ended (add a new one). */
export const restoreStudent = (id: string) => save('students', { id, archived: 0 });
export const restoreGroup = (id: string) => save('groups', { id, archived: 0 });
