import { type Ledger, accountInfo, allTime, isPayable } from '../balance';
import { csvText } from '../export/files';
import { buildExport, type What } from '../export/tables';
import { statementHtml } from '../report';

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
const csv = (l: Ledger, what: What) => csvText(buildExport(l, { what, range, balances: true }).tables[0], ',');

describe('payer-less (payday) payments', () => {
  it('are listed in the payments CSV without an account name crash', () => {
    const text = csv(ledger, 'payments');
    expect(text).toContain('1050.00');
    expect(text).toContain('20.00');
  });

  it('never appear on a student statement', () => {
    const html = statementHtml(ledger, { studentId: 's1' }, range, { teacherName: '', currency: 'USD' });
    expect(html).toContain('20.00');
    expect(html).not.toContain('1,050.00');
  });

  it('do not break the lessons CSV', () => {
    expect(() => csv(ledger, 'lessons')).not.toThrow();
  });
});

describe('an archived student', () => {
  const archived = { ...student, archived: 1 as const };
  const withLesson: Ledger = {
    ...ledger,
    lessons: [{ ...base, id: 'l1', date: '2026-02-03', start_time: null, duration_min: 60, student_id: 's1', group_id: null, topic: '', notes: '', homework: '', homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', event_key: null, lesson_count: null, billing: null }],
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

  it('a per-student group never pays itself (its students do), unless it still holds a balance from billing as a whole', () => {
    expect(isPayable({ archived: 0, billing: 'per_student' }, 0)).toBe(false);
    expect(isPayable({ archived: 0, billing: 'group' }, 0)).toBe(true);
    expect(isPayable({ archived: 0, billing: 'per_student' }, 3000)).toBe(true);
    expect(isPayable({ archived: 1, billing: 'group' }, 0)).toBe(false);
  });
});

describe('a two-lesson lesson', () => {
  const twice: Ledger = {
    ...ledger,
    lessons: [{ ...base, id: 'l2', date: '2026-02-03', start_time: null, duration_min: 90, student_id: 's1', group_id: null, topic: '', notes: '', homework: '', homework_status: null, status: 'done', billable: 1, rate_cents: 4000, created_at: '', event_key: null, lesson_count: 2, billing: null }],
    charges: { l2: [{ studentId: 's1', cents: 8000 }] },
    payments: [],
  };

  it('shows 2 lessons in the earnings totals, matching the 2 × rate it bills', () => {
    const s = allTime(twice);
    expect(s.billedCents).toBe(8000);
    expect(s.lessons).toBe(2);
    expect(s.accounts[0].lessons).toBe(2);
  });

  it('exports the count to the CSV and the statement', () => {
    expect(csv(twice, 'lessons')).toContain(',90,2,40.00,80.00,');
    expect(statementHtml(twice, { studentId: 's1' }, range, { teacherName: '', currency: 'USD' })).toContain('2 lessons');
  });
});
