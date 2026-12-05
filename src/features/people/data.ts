/** Queries and cascading writes for students, groups and their progress records. */
import { useSyncExternalStore } from 'react';

import { query, remove, run, subscribe, transaction, useFirst, useQuery } from '@/db/db';
import { now } from '@/db/hlc';
import type { Assessment, AttendanceStatus, Group, Lesson, Student, SyllabusItem, TableName } from '@/db/schema';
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

export const useGroupAttendance = (groupId: string) =>
  useQuery<{ student_id: string; status: AttendanceStatus }>(
    `SELECT a.student_id, a.status FROM attendance a JOIN lessons l ON l.id = a.lesson_id AND l.deleted = 0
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

/** Soft-delete a student with everything that belongs to them. */
export const deleteStudent = (id: string) =>
  transaction(async () => {
    for (const table of ['lessons', 'attendance', 'syllabus_items', 'assessments', 'payments', 'slots', 'group_members'] as const) {
      await tombstone(table, 'student_id = ?', id);
    }
    await remove('students', id);
  });

/** Soft-delete a group with its lessons, memberships and syllabus. */
export const deleteGroup = (id: string) =>
  transaction(async () => {
    await tombstone('attendance', 'lesson_id IN (SELECT id FROM lessons WHERE group_id = ?)', id);
    for (const table of ['lessons', 'syllabus_items', 'payments', 'slots', 'group_members'] as const) {
      await tombstone(table, 'group_id = ?', id);
    }
    await remove('groups', id);
  });
