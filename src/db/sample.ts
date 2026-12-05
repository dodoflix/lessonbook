import { addDays, isoWeekday, today } from '@/domain/dates';
import { type Account, lessonCharges } from '@/domain/charges';
import { t } from '@/i18n';

import { first, query, remove, save, transaction, useFirst } from './db';
import type { AttendanceStatus, HomeworkStatus, LessonStatus, TableName } from './schema';

/** Pipe-separated list from the language files (topics, notes). */
const list = (key: string) => t(key).split('|');

// Sample rows are told apart by id: every row `loadSampleData` writes has a `sample-` id (so it survives sync and backups), and rows
// the teacher adds later for a sample student or group point at one through these columns.
const PREFIX = 'sample-';
export const isSampleId = (id: string) => id.startsWith(PREFIX);
const sampleId = (...parts: (string | number | undefined)[]) => ['sample', ...parts].join('-');
const OWNED: Partial<Record<TableName, string[]>> = {
  students: [],
  groups: [],
  group_members: ['group_id', 'student_id'],
  lessons: ['student_id', 'group_id'],
  attendance: ['lesson_id', 'student_id'],
  syllabus_items: ['student_id', 'group_id'],
  assessments: ['student_id'],
  payments: ['student_id', 'group_id'],
  slots: ['student_id', 'group_id'],
  events: ['student_id', 'group_id', 'slot_id'],
};
const tables = Object.keys(OWNED) as TableName[];
const ownedBySample = (table: TableName) => ['id', ...OWNED[table]!].map((c) => `${c} LIKE '${PREFIX}%'`).join(' OR ');
const HAS_SAMPLE = tables.map((table) => `SELECT 1 AS x FROM ${table} WHERE deleted = 0 AND (${ownedBySample(table)})`).join(' UNION ALL ') + ' LIMIT 1';

export const hasSampleData = async () => !!(await first(HAS_SAMPLE));

/** Reactive; `undefined` while loading. */
export function useHasSampleData(): boolean | undefined {
  const row = useFirst(HAS_SAMPLE);
  return row === undefined ? undefined : row !== null;
}

/** Soft-delete the sample rows and everything the teacher attached to them. Real students and groups stay (a real student in a sample group only loses the membership). */
export const removeSampleData = () =>
  transaction(async () => {
    for (const table of tables) {
      for (const { id } of await query<{ id: string }>(`SELECT id FROM ${table} WHERE deleted = 0 AND (${ownedBySample(table)})`)) await remove(table, id);
    }
  });

const STUDENTS = [
  { name: 'Mia Chen', subject: 'maths', color: 0, rate: 3500, guardian: 'Linda Chen' },
  { name: 'Emre Yıldız', subject: 'physics', color: 1, rate: 4000, guardian: 'Selma Yıldız' },
  { name: 'Zeynep Kaya', subject: 'english', color: 2, rate: 3000, guardian: 'Ahmet Kaya' },
  { name: 'Oliver Smith', subject: 'chemistry', color: 3, rate: 3500, guardian: 'Grace Smith' },
  { name: 'Defne Arslan', subject: 'maths', color: 4, rate: 3500, guardian: 'Burcu Arslan' },
  { name: 'Noah Johnson', subject: 'music', color: 5, rate: 4500, guardian: 'Dana Johnson' },
];

// Recurring week: who, ISO weekday, start, minutes. Students are indexes into STUDENTS; groups into the two sample groups.
const WEEK: { student?: number; group?: number; weekday: number; time: string; min: number }[] = [
  { student: 0, weekday: 1, time: '16:00', min: 60 },
  { student: 1, weekday: 2, time: '17:00', min: 60 },
  { group: 0, weekday: 2, time: '18:30', min: 90 },
  { student: 2, weekday: 3, time: '16:30', min: 45 },
  { student: 3, weekday: 4, time: '15:30', min: 60 },
  { group: 1, weekday: 4, time: '18:30', min: 90 },
  { student: 5, weekday: 5, time: '17:00', min: 30 },
  { student: 4, weekday: 6, time: '10:00', min: 60 },
];

// Deterministic, so the sample always looks the same.
let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A realistic tutor's month: students, groups, timetable, lessons, syllabus, payments, assessments. Dates are relative to today. */
export async function loadSampleData(): Promise<void> {
  const now = today();
  const from = addDays(now, -35);
  const notes = list('settings.sample.notes');

  await transaction(async () => {
    if (await hasSampleData()) return; // double tap, or another device already added it
    seed = 7;
    const studentIds: string[] = [];
    for (const [i, s] of STUDENTS.entries()) {
      studentIds.push(
        await save('students', {
          id: sampleId('student', i),
          name: s.name,
          subject: t(`settings.sample.subjects.${s.subject}`),
          color: s.color,
          rate_cents: s.rate,
          guardian_name: s.guardian,
          guardian_contact: '',
        }),
      );
    }

    const GROUPS = [
      { name: t('settings.sample.groups.maths'), subject: 'maths', color: 6, rate: 2000, billing: 'per_student' as const, members: [0, 4, 3] },
      { name: t('settings.sample.groups.ielts'), subject: 'english', color: 7, rate: 6000, billing: 'group' as const, members: [2, 1, 5] },
    ];
    const groupIds: string[] = [];
    for (const g of GROUPS) {
      const id = await save('groups', { id: sampleId('group', groupIds.length), name: g.name, subject: t(`settings.sample.subjects.${g.subject}`), color: g.color, rate_cents: g.rate, billing: g.billing });
      groupIds.push(id);
      for (const m of g.members) await save('group_members', { id: `${id}:${studentIds[m]}`, group_id: id, student_id: studentIds[m] });
    }

    const slotsStart = from; // no earlier: a session before the first lesson would show as unlogged history
    for (const w of WEEK) {
      await save('slots', {
        id: sampleId('slot', WEEK.indexOf(w)),
        weekday: w.weekday,
        start_time: w.time,
        duration_min: w.min,
        student_id: w.student === undefined ? null : studentIds[w.student],
        group_id: w.group === undefined ? null : groupIds[w.group],
        starts_on: slotsStart,
        ends_on: null,
      });
    }

    // Lessons: every slot occurrence in the last five weeks.
    const billed = new Map<string, { account: Account; cents: number }>();
    const owner = new Map<string, { account: Account; subject: string; lessons: { id: string; date: string; hasHomework: boolean; taught: boolean }[] }>();
    let n = 0;
    for (let d = from; d < now; d = addDays(d, 1)) {
      for (const w of WEEK.filter((x) => x.weekday === isoWeekday(d))) {
        n++;
        const subject = w.student !== undefined ? STUDENTS[w.student].subject : GROUPS[w.group!].subject;
        const account: Account = w.student !== undefined ? { studentId: studentIds[w.student] } : { groupId: groupIds[w.group!] };
        const key = account.studentId ?? account.groupId!;
        const entry = owner.get(key) ?? { account, subject, lessons: [] };
        owner.set(key, entry);

        const status: LessonStatus = n % 11 === 0 ? 'cancelled' : n % 17 === 0 ? 'no_show' : 'done';
        const topics = list(`settings.sample.topics.${subject}`);
        const topic = status === 'done' ? topics[Math.min(entry.lessons.length, topics.length - 1)] : '';
        const rate = w.student !== undefined ? STUDENTS[w.student].rate : GROUPS[w.group!].rate;
        const lesson = {
          date: d,
          start_time: w.time,
          duration_min: w.min,
          student_id: w.student !== undefined ? studentIds[w.student] : null,
          group_id: w.group !== undefined ? groupIds[w.group] : null,
          topic,
          notes: status === 'done' && rnd() < 0.5 ? notes[Math.floor(rnd() * notes.length)] : '',
          homework: status === 'done' && rnd() < 0.8 ? t('settings.sample.homework', { topic }) : '',
          homework_status: null as HomeworkStatus | null,
          status,
          billable: status === 'cancelled' ? (0 as const) : (1 as const),
          rate_cents: rate,
          lesson_count: null, // sample rates are hourly
          billing: w.group !== undefined ? GROUPS[w.group].billing : null,
        };
        // Homework set last time gets its verdict at this lesson.
        const prev = entry.lessons.at(-1);
        const id = await save('lessons', { id: sampleId('lesson', d, WEEK.indexOf(w)), ...lesson });
        if (prev && prev.hasHomework && status === 'done') {
          const r = rnd();
          await save('lessons', { id: prev.id, homework_status: r < 0.6 ? 'done' : r < 0.85 ? 'partial' : 'missed' });
        }
        entry.lessons.push({ id, date: d, hasHomework: !!lesson.homework, taught: status === 'done' });

        const attendance: { student_id: string; status: AttendanceStatus }[] = [];
        if (w.group !== undefined) {
          for (const m of GROUPS[w.group].members) {
            const r = rnd();
            // Done: mostly present, sometimes late, sometimes excused (not billed, and not counted against the student, so a report never shows "0 of 1" for a held lesson).
            // A no-show is an absence; a cancelled lesson excuses everybody.
            const s: AttendanceStatus = status === 'no_show' ? 'absent' : status === 'cancelled' ? 'excused' : r < 0.78 ? 'present' : r < 0.9 ? 'late' : 'excused';
            attendance.push({ student_id: studentIds[m], status: s });
            await save('attendance', { id: `${id}:${studentIds[m]}`, lesson_id: id, student_id: studentIds[m], status: s });
          }
        }
        for (const c of lessonCharges({ ...lesson, rate_cents: rate }, { attendance })) {
          const k = c.studentId ?? c.groupId!;
          const cur = billed.get(k) ?? { account: c.studentId ? { studentId: c.studentId } : { groupId: c.groupId! }, cents: 0 };
          cur.cents += c.cents;
          billed.set(k, cur);
        }
      }
    }

    // Syllabus: six topics each; topic i is covered by the i-th lesson when that one was held (a cancelled or missed slot teaches nothing).
    for (const { account, subject, lessons } of owner.values()) {
      const topics = list(`settings.sample.topics.${subject}`);
      for (let i = 0; i < topics.length; i++) {
        const l = lessons[i];
        await save('syllabus_items', {
          id: sampleId('syllabus', account.studentId ?? account.groupId, i),
          student_id: account.studentId ?? null,
          group_id: account.groupId ?? null,
          title: topics[i],
          position: (i + 1) * 1000,
          covered_on: l?.taught ? l.date : null,
          lesson_id: l?.taught ? l.id : null,
        });
      }
    }

    // Payments: most accounts are mostly paid up, a few are not, so balances differ.
    const paidShare = [1, 0.6, 1, 0, 0.5, 1];
    const methods = list('settings.sample.methods');
    const keys = [...studentIds, ...groupIds];
    for (let i = 0; i < keys.length; i++) {
      const b = billed.get(keys[i]);
      if (!b) continue;
      const share = i < studentIds.length ? paidShare[i] : 0.5;
      // Paid up means exactly the bill (rounding to whole currency units could overpay by 50 cents and show "credit"); partial payers pay a round amount, never more than billed.
      const total = share >= 1 ? b.cents : Math.min(b.cents, Math.round((b.cents * share) / 100) * 100);
      if (!total) continue;
      const half = Math.round(total / 2 / 100) * 100;
      for (const [k, cents, day] of [[0, half, -24], [1, total - half, -9]] as const) {
        if (cents <= 0) continue;
        await save('payments', {
          id: sampleId('payment', i, k),
          student_id: b.account.studentId ?? null,
          group_id: b.account.groupId ?? null,
          date: addDays(now, day),
          amount_cents: cents,
          method: methods[(i + k) % methods.length],
        });
      }
    }

    // A few assessments.
    const titles = list('settings.sample.assessments');
    for (const [i, [s, title, score, max, ago]] of ([
      [0, 0, 78, 100, 21], [0, 1, 17, 20, 7], [1, 0, 64, 100, 18], [2, 2, 6.5, 9, 14], [3, 1, 14, 20, 10], [4, 0, 91, 100, 12], [4, 1, 18, 20, 3],
    ] as const).entries()) {
      await save('assessments', { id: sampleId('assessment', i), student_id: studentIds[s], date: addDays(now, -ago), title: titles[title], score, max_score: max });
    }
  });
}
