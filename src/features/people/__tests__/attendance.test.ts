import { effectiveAttendance } from '../logic';

describe('effectiveAttendance: what a student did in a lesson', () => {
  test.each([
    // [lesson status, attendance row, result]
    ['done', undefined, 'present'], // own lesson
    ['done', null, 'present'],
    ['done', 'present', 'present'],
    ['done', 'late', 'late'],
    ['done', 'absent', 'absent'],
    ['done', 'excused', 'excused'],
    ['cancelled', undefined, null], // nobody's attendance
    ['cancelled', 'excused', null], // however the rows look (a cancelled group lesson excuses everyone)
    ['cancelled', 'present', null],
    ['no_show', undefined, 'absent'], // own lesson: they did not come
    ['no_show', 'absent', 'absent'],
    // A group no-show keeps its rows (they decide who is billed), but nobody came:
    ['no_show', 'present', 'absent'],
    ['no_show', 'late', 'absent'],
    ['no_show', 'excused', 'excused'], // an explicit excuse stays an excuse
  ] as const)('%s lesson, row %s → %s', (status, att, out) => {
    expect(effectiveAttendance({ status, att })).toBe(out);
  });
});
