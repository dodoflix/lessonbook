import type { AttendanceStatus, GroupBilling, LessonStatus } from '@/db/schema';

import { type Charge, lessonCharges } from '../charges';

// Every combination that can reach the biller, against the rules written out as a plain table of "who is charged".
type Att = { student_id: string; status: AttendanceStatus }[] | undefined;
const ATTENDANCE: [string, Att, string[]][] = [
  ['no rows (members are billed)', undefined, ['m1', 'm2']],
  ['empty rows (members are billed)', [], ['m1', 'm2']],
  ['all present', [{ student_id: 'a', status: 'present' }, { student_id: 'b', status: 'present' }], ['a', 'b']],
  ['present + late', [{ student_id: 'a', status: 'present' }, { student_id: 'b', status: 'late' }], ['a', 'b']],
  ['one absent', [{ student_id: 'a', status: 'present' }, { student_id: 'b', status: 'absent' }], ['a']],
  ['one excused', [{ student_id: 'a', status: 'excused' }, { student_id: 'b', status: 'late' }], ['b']],
  ['everyone absent', [{ student_id: 'a', status: 'absent' }, { student_id: 'b', status: 'absent' }], []],
  ['everyone excused', [{ student_id: 'a', status: 'excused' }], []],
  ['a student who is not a member any more', [{ student_id: 'ex-member', status: 'present' }], ['ex-member']],
];

const RATE = 4000;
const cents = (minutes: number, count: number | null) => (count === null ? Math.round((RATE * minutes) / 60) : RATE * count);

describe('lessonCharges, every combination', () => {
  for (const status of ['done', 'no_show', 'cancelled'] as LessonStatus[]) {
    for (const billable of [0, 1] as const) {
      for (const count of [null, 1, 3]) {
        const minutes = 50;
        const base = { duration_min: minutes, lesson_count: count, status, billable, rate_cents: RATE };
        const charged = status !== 'cancelled' && billable === 1;
        const label = `${status}, billable ${billable}, ${count === null ? 'hourly' : `${count} lessons`}`;

        it(`student lesson: ${label}`, () => {
          expect(lessonCharges({ ...base, student_id: 's', group_id: null })).toEqual(charged ? [{ studentId: 's', cents: cents(minutes, count) }] : []);
        });

        for (const billing of ['group', 'per_student'] as GroupBilling[]) {
          for (const [what, attendance, who] of ATTENDANCE) {
            it(`${billing} group lesson: ${label}, ${what}`, () => {
              const got = lessonCharges({ ...base, student_id: null, group_id: 'g' }, { billing, attendance, memberIds: ['m1', 'm2'] });
              const expected: Charge[] = !charged ? [] : billing === 'group' ? [{ groupId: 'g', cents: cents(minutes, count) }] : who.map((studentId) => ({ studentId, cents: cents(minutes, count) }));
              expect(got).toEqual(expected);
            });
          }
        }
      }
    }
  }

  it('a lesson of neither a student nor a group charges nobody', () => {
    expect(lessonCharges({ student_id: null, group_id: null, duration_min: 60, lesson_count: null, status: 'done', billable: 1, rate_cents: RATE })).toEqual([]);
  });

  it('a zero rate is a valid, free lesson (charge of 0 cents, not "unpaid")', () => {
    expect(lessonCharges({ student_id: 's', group_id: null, duration_min: 60, lesson_count: 2, status: 'done', billable: 1, rate_cents: 0 })).toEqual([{ studentId: 's', cents: 0 }]);
  });
});
