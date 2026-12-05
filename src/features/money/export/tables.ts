/** The datasets every export format is made from (Excel, CSV, PDF, JSON), so the figures cannot differ between them. No platform imports. */
import type { Lesson, Payment } from '@/db/schema';
import { type Account, type Range, accountKey, summarize } from '@/domain/charges';
import { lessonsIn } from '@/domain/money';
import { t } from '@/i18n';
import { type Ledger, accountInfo } from '../balance';
import { methodLabel } from '../report';

export type What = 'lessons' | 'payments' | 'summary' | 'all';
/** Money is integer cents, a date is `YYYY-MM-DD`, an empty cell is null. */
export type Value = string | number | null;
export type ColumnType = 'text' | 'date' | 'int' | 'money';

export interface Column {
  /** Machine name (JSON key). */
  key: string;
  header: string;
  type: ColumnType;
  /** The printed report adds a total row for this column. */
  sum?: boolean;
}

export interface Table {
  key: 'lessons' | 'payments' | 'summary';
  name: string;
  columns: Column[];
  rows: Value[][];
}

/** What the Earnings screen shows for the same period (or for one student/group). */
export interface Figures {
  billedCents: number;
  receivedCents: number;
  lessons: number;
  minutes: number;
  /** All-time balance owed (the sum of what is owed, or one account's balance); null in payday mode, where nobody owes the teacher individually. */
  balanceCents: number | null;
}

export interface Export {
  tables: Table[];
  figures: Figures;
}

interface Line {
  account: Account;
  billed: number;
  received: number;
  lessons: number;
  minutes: number;
  /** All-time balance; null for a group that is not billed as a whole (its students owe, not the group). */
  balance: number | null;
}

export interface Options {
  what: What;
  range: Range;
  /** Only this student's or group's lessons, payments and balance. */
  owner?: Account;
  /** Include balances (not in payday mode). */
  balances: boolean;
}

const col = (key: string, type: ColumnType, sum?: boolean): Column => ({ key, header: t(`money.csv.${key}`), type, sum });

export function buildExport(ledger: Ledger, { what, range, owner, balances }: Options): Export {
  const key = owner && accountKey(owner);
  const inRange = (date: string) => date >= range.from && date <= range.to;
  const summary = summarize(ledger.lessons, ledger.charges, ledger.payments, range);
  const wanted = (k: Table['key']) => what === 'all' || what === k;
  const tables: Table[] = [];

  // The period's lessons (all, or one student's or group's) with what each earned.
  // A student sees their own share of a group lesson; a group or the whole practice sees the lesson's full price.
  const lessons: { l: Lesson; cents: number }[] = [];
  for (const l of ledger.lessons) {
    if (!inRange(l.date)) continue;
    const charges = ledger.charges[l.id];
    const mine = !owner || (owner.groupId ? l.group_id === owner.groupId : l.student_id === owner.studentId || charges.some((c) => accountKey(c) === key));
    if (mine) lessons.push({ l, cents: charges.reduce((sum, c) => (owner?.studentId && accountKey(c) !== key ? sum : sum + c.cents), 0) });
  }

  // One line per account (or the one person asked for). A group's own line counts its lessons, whoever was billed for them; it owes a balance only when it is billed as a whole.
  const lines: Line[] = summary.accounts
    .filter((a) => !key || accountKey(a.account) === key)
    .map((a) => ({ account: a.account, billed: a.billedCents, received: a.receivedCents, lessons: a.lessons, minutes: a.minutes, balance: a.balanceCents }));
  if (owner && !lines.length) lines.push({ account: owner, billed: 0, received: 0, lessons: 0, minutes: 0, balance: owner.groupId ? null : 0 });
  if (owner?.groupId) {
    const taught = lessons.filter((x) => x.l.status === 'done');
    Object.assign(lines[0], { billed: lessons.reduce((s, x) => s + x.cents, 0), lessons: taught.reduce((s, x) => s + lessonsIn(x.l), 0), minutes: taught.reduce((s, x) => s + x.l.duration_min, 0) });
  }

  if (wanted('lessons')) {
    tables.push({
      key: 'lessons',
      name: t('money.export.what.lessons'),
      columns: [col('date', 'date'), col('time', 'text'), col('who', 'text'), col('topic', 'text'), col('duration', 'int'), col('lessons', 'int'), col('rate', 'money'), col('amount', 'money', true), col('status', 'text')],
      rows: lessons.map(({ l, cents }) => {
        const status = t(`money.status.${l.status}`);
        return [l.date, l.start_time, lessonName(ledger, l), l.topic, l.duration_min, l.lesson_count, l.rate_cents, cents, l.billable || l.status === 'cancelled' ? status : t('money.csv.notBilled', { status })];
      }),
    });
  }

  if (wanted('payments')) {
    const rows: Value[][] = [];
    // The ledger lists payments newest first; exports read oldest first.
    for (const p of [...ledger.payments].reverse()) {
      if (!inRange(p.date) || (owner && payerKey(p) !== key)) continue;
      rows.push([p.date, payerName(ledger, p), p.amount_cents, methodLabel(p.method), p.note]);
    }
    tables.push({ key: 'payments', name: t('money.export.what.payments'), columns: [col('date', 'date'), col('from', 'text'), col('amount', 'money', true), col('method', 'text'), col('note', 'text')], rows });
  }

  if (wanted('summary')) {
    const rows = lines
      .filter((a) => owner || a.billed || a.received || (balances && a.balance))
      .sort((a, b) => b.billed - a.billed)
      .map((a) => {
        const info = accountInfo(ledger, a.account);
        const row: Value[] = [info.name, t(info.isGroup ? 'money.csv.group' : 'money.csv.student'), a.lessons, a.minutes, a.billed, a.received];
        return balances ? [...row, a.balance] : row;
      });
    tables.push({
      key: 'summary',
      name: t('money.export.what.summary'),
      columns: [col('who', 'text'), col('kind', 'text'), col('lessons', 'int', true), col('duration', 'int', true), col('billed', 'money', true), col('received', 'money', true), ...(balances ? [col('balance', 'money', true)] : [])],
      rows,
    });
  }

  const one = lines[0];
  const figures: Figures = owner
    ? { billedCents: one.billed, receivedCents: one.received, lessons: one.lessons, minutes: one.minutes, balanceCents: balances ? one.balance : null }
    : { billedCents: summary.billedCents, receivedCents: summary.receivedCents, lessons: summary.lessons, minutes: summary.minutes, balanceCents: balances ? summary.outstandingCents : null };
  return { tables, figures };
}

/** The first and last date anything happened on: what "all time" covers. Today when there is nothing yet. */
export function dataBounds(ledger: Pick<Ledger, 'lessons' | 'payments'>, today: string): Range {
  const dates = [...ledger.lessons.map((l) => l.date), ...ledger.payments.map((p) => p.date)].sort();
  return { from: dates[0] ?? today, to: dates.at(-1) ?? today };
}

const lessonName = (ledger: Ledger, l: Lesson) => (l.student_id ? ledger.students.get(l.student_id)?.name : ledger.groups.get(l.group_id ?? '')?.name) ?? '';
const payerAccount = (p: Payment): Account | null => (p.student_id ? { studentId: p.student_id } : p.group_id ? { groupId: p.group_id } : null);
const payerKey = (p: Payment) => {
  const a = payerAccount(p);
  return a && accountKey(a);
};
const payerName = (ledger: Ledger, p: Payment) => {
  const a = payerAccount(p);
  return a ? accountInfo(ledger, a).name : t('money.payday.title'); // a payday payment has no payer
};
