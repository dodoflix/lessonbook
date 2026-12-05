import { type Ledger, accountInfo, allTime, isPayable } from '../balance';
import { lessonsCsv, paymentsCsv, statementHtml } from '../report';

const base = { updated_at: '', deleted: 0 as const };
const student = { ...base, id: 's1', name: 'Oliver', subject: '', color: 0, rate_cents: null, guardian_name: '', guardian_contact: '', contact: '', notes: '', archived: 0 as const, created_at: '', avatar: null };
const ledger: Ledger = {
  lessons: [],
  charges: {},
  payments: [
    { ...base, id: 'payday:2026-02-15', student_id: null, group_id: null, date: '2026-02-15', amount_cents: 105000, method: 'payday_auto', note: '' },
    { ...base, id: 'p1', student_id: 's1', group_id: null, date: '2026-02-10', amount_cents: 2000, method: 'cash', note: '' },
  ],
  students: new Map([['s1', student]]),
  groups: new Map(),
};
const range = { from: '2026-02-01', to: '2026-02-28' };

describe('payer-less (payday) payments', () => {
  it('are listed in the payments CSV without an account name crash', () => {
    const csv = paymentsCsv(ledger, range);
    expect(csv).toContain('1050.00');
    expect(csv).toContain('20.00');
  });

  it('never appear on a student statement', () => {
    const html = statementHtml(ledger, { studentId: 's1' }, range, { teacherName: '', currency: 'USD' });
    expect(html).toContain('20.00');
    expect(html).not.toContain('1,050.00');
  });

  it('do not break the lessons CSV', () => {
    expect(() => lessonsCsv(ledger, range)).not.toThrow();
  });
});

describe('an archived student', () => {
  const archived = { ...student, archived: 1 as const };
  const withLesson: Ledger = {
    ...ledger,
    lessons: [{ ...base, id: 'l1', date: '2026-02-03', start_time: null, duration_min: 60, student_id: 's1', group_id: null, topic: '', notes: '', homework: '', homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', event_key: null, lesson_count: null }],
    charges: { l1: [{ studentId: 's1', cents: 4000 }] },
    payments: [],
    students: new Map([['s1', archived]]),
  };

  it('keeps their balance and is labelled archived in the money rows', () => {
    const row = allTime(withLesson).accounts.find((a) => a.account.studentId === 's1')!;
    expect(row.balanceCents).toBe(4000);
    expect(accountInfo(withLesson, { studentId: 's1' })).toMatchObject({ name: 'Oliver', archived: true });
  });

  it('is offered for payment only while a balance is left', () => {
    expect(isPayable(archived, 4000)).toBe(true);
    expect(isPayable(archived, -500)).toBe(true);
    expect(isPayable(archived, 0)).toBe(false);
    expect(isPayable(student, 0)).toBe(true);
  });
});
