import type { Ledger } from '../balance';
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
