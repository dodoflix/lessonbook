import { attendanceStats, contactUrl, effectiveAttendance, homeworkRate, inPeriod, periodRange, positionBetween, scoreTrend, syllabusProgress } from '../logic';

describe('attendance', () => {
  it('derives student-lesson attendance from lesson status', () => {
    expect(effectiveAttendance({ status: 'done' })).toBe('present');
    expect(effectiveAttendance({ status: 'no_show' })).toBe('absent');
    expect(effectiveAttendance({ status: 'cancelled', att: 'present' })).toBeNull();
    expect(effectiveAttendance({ status: 'done', att: 'late' })).toBe('late');
  });
  it('ignores excused and cancelled', () => {
    expect(attendanceStats(['present', 'late', 'absent', 'excused', null])).toEqual({ attended: 2, total: 3, rate: 2 / 3 });
    expect(attendanceStats([]).rate).toBeNull();
  });
  it('weights each lesson by the lessons it stands for', () => {
    expect(attendanceStats(['present', 'absent', 'excused'], [2, 1, 5])).toEqual({ attended: 2, total: 3, rate: 2 / 3 });
  });
});

describe('homework & syllabus', () => {
  it('weights partial as half and skips unchecked', () => {
    expect(homeworkRate(['done', 'partial', 'missed', null])).toBe(0.5);
    expect(homeworkRate([null])).toBeNull();
  });
  it('counts covered items', () => {
    expect(syllabusProgress([{ covered_on: '2026-01-01' }, { covered_on: null }])).toEqual({ covered: 1, total: 2, ratio: 0.5 });
    expect(syllabusProgress([]).ratio).toBe(0);
  });
  it('picks positions between neighbours', () => {
    expect(positionBetween()).toBe(1);
    expect(positionBetween(3)).toBe(4);
    expect(positionBetween(undefined, 3)).toBe(2);
    expect(positionBetween(1, 2)).toBe(1.5);
  });
});

describe('scores & contact', () => {
  it('detects trend vs earlier average', () => {
    expect(scoreTrend([70])).toBeNull();
    expect(scoreTrend([70, 80, 90])).toBe('up');
    expect(scoreTrend([90, 80, 60])).toBe('down');
    expect(scoreTrend([80, 80, 81])).toBe('flat');
  });
  it('builds tel/mailto links', () => {
    expect(contactUrl(' (555) 123-4567 ')).toBe('tel:5551234567');
    expect(contactUrl('a@b.co')).toBe('mailto:a@b.co');
    expect(contactUrl('  ')).toBeNull();
  });
});

describe('periods', () => {
  it('computes month, last month and term ranges', () => {
    expect(periodRange('month', '2026-03-15')).toMatchObject({ kind: 'month', from: '2026-03-01', to: '2026-03-31' });
    expect(periodRange('last', '2026-03-15')).toMatchObject({ from: '2026-02-01', to: '2026-02-28' });
    expect(periodRange('last', '2026-01-10')).toMatchObject({ from: '2025-12-01', to: '2025-12-31' });
    expect(periodRange('term', '2026-03-31')).toMatchObject({ from: '2026-01-01', to: '2026-03-31' });
    expect(inPeriod('1999-01-01', periodRange('all', '2026-03-15'))).toBe(true);
    expect(inPeriod('2026-04-01', periodRange('month', '2026-03-15'))).toBe(false);
  });
});
