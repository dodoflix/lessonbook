/**
 * Cross-checks every place that shows money or lesson tallies against one independent oracle, on seeded random data
 * around the awkward dates (week start, month end, year end, a leap day): Earnings totals, per-account balances, chart
 * bars, Today's week chip, the CSV exports and the printable statement must all tell the same story.
 */
import type { Attendance, Group, GroupBilling, Lesson, LessonStatus, Payment, Student } from '@/db/schema';
import { type Account, accountKey, earnedIn, summarize } from '@/domain/charges';
import { addDays, endOfMonth, startOfMonth, startOfWeek } from '@/domain/dates';
import { formatMoney } from '@/domain/money';
import { weekSummary } from '@/features/capture/schedule';

import { allTime, buildLedger, type Ledger } from '../balance';
import { buckets, type Period, rangeOf, shift } from '../periods';
import { csvText, jsonText } from '../export/files';
import { buildExport } from '../export/tables';
import { xlsx } from '../export/xlsx';
import { statementHtml } from '../report';
import { readXlsx } from './unzip';

const base = { updated_at: '', deleted: 0 as const };

// ---- seeded data ----------------------------------------------------------------------------------------------

/** mulberry32: small, deterministic. */
const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const STUDENT_IDS = ['s0', 's1', 's2', 's3', 's4'];
const DATES: string[] = [];
for (let d = '2027-12-20'; d <= '2028-03-05'; d = addDays(d, 1)) DATES.push(d);

function world(seed: number) {
  const r = rng(seed);
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(r() * xs.length)];
  const students: Student[] = STUDENT_IDS.map((id, i) => ({ ...base, id, name: `Student ${i}`, subject: '', color: i, rate_cents: i % 2 ? 3000 + i * 150 : null, guardian_name: '', guardian_contact: '', contact: '', notes: '', archived: (i === 4 ? 1 : 0) as 0 | 1, created_at: '', avatar: null }));
  const group = (id: string, billing: GroupBilling): Group => ({ ...base, id, name: id, subject: '', color: 6, rate_cents: 2000, billing, notes: '', archived: 0, created_at: '' });
  const groups = [group('gp', 'per_student'), group('gg', 'group')];
  const members = [
    { group_id: 'gp', student_id: 's0' }, { group_id: 'gp', student_id: 's1' }, { group_id: 'gp', student_id: 's4' },
    { group_id: 'gg', student_id: 's2' }, { group_id: 'gg', student_id: 's3' },
  ];
  const lessons: Lesson[] = [];
  const attendance: Pick<Attendance, 'lesson_id' | 'student_id' | 'status'>[] = [];
  const n = 25 + Math.floor(r() * 40);
  for (let i = 0; i < n; i++) {
    const owner = pick(['s0', 's1', 's2', 's3', 's4', 'gp', 'gg', 'gp']);
    const isGroup = owner.startsWith('g');
    const status = pick<LessonStatus>(['done', 'done', 'done', 'done', 'cancelled', 'no_show']);
    const l: Lesson = {
      ...base, id: `l${i}`, date: pick(DATES), start_time: r() < 0.7 ? '16:00' : null, duration_min: pick([30, 40, 45, 50, 60, 90]),
      student_id: isGroup ? null : owner, group_id: isGroup ? owner : null, topic: '', notes: '', homework: '', homework_status: null,
      status, billable: r() < 0.85 ? 1 : 0, rate_cents: pick([0, 1999, 2500, 3333, 4000, 6050]), created_at: '', event_key: null,
      lesson_count: r() < 0.4 ? pick([1, 2, 3, 5]) : null,
      billing: isGroup ? pick<GroupBilling | null>([null, 'group', 'per_student']) : null, // own mode, often not the group's current one; null = synced from an older app
    };
    lessons.push(l);
    if (owner === 'gp' && r() < 0.8) for (const m of members.filter((x) => x.group_id === 'gp')) attendance.push({ lesson_id: l.id, student_id: m.student_id, status: pick(['present', 'present', 'late', 'absent', 'excused'] as const) });
  }
  const payments: Payment[] = [];
  const payers = ['s0', 's1', 's2', 's3', 's4', 'gg', 'gp'];
  for (let i = 0; i < 12; i++) {
    const payer = pick(payers);
    payments.push({ ...base, id: `p${i}`, student_id: payer.startsWith('s') ? payer : null, group_id: payer.startsWith('g') ? payer : null, date: pick(DATES), amount_cents: pick([500, 1000, 2550, 5000, 12345]), method: 'cash', note: '' });
  }
  // A payday payment settles a whole period and belongs to nobody.
  payments.push({ ...base, id: 'payday:2028-01-15', student_id: null, group_id: null, date: '2028-01-15', amount_cents: 7777, method: 'payday', note: '' });
  payments.sort((a, b) => b.date.localeCompare(a.date));
  return { students, groups, members, lessons, attendance, payments, ledger: buildLedger(lessons, attendance, members, payments, students, groups, 1) };
}

// ---- the oracle: written out per rule, sharing no code with src/domain --------------------------------------------

type W = ReturnType<typeof world>;
function expectedCharges(w: W, l: Lesson): Map<string, number> {
  const out = new Map<string, number>();
  if (l.status === 'cancelled' || !l.billable) return out;
  const cents = l.lesson_count !== null ? l.rate_cents * l.lesson_count : Math.round((l.rate_cents * l.duration_min) / 60);
  if (l.student_id) return out.set(`s:${l.student_id}`, cents);
  const g = w.groups.find((x) => x.id === l.group_id)!;
  if ((l.billing ?? g.billing) === 'group') return out.set(`g:${g.id}`, cents);
  const rows = w.attendance.filter((a) => a.lesson_id === l.id);
  const who = rows.length ? rows.filter((a) => a.status === 'present' || a.status === 'late').map((a) => a.student_id) : w.members.filter((m) => m.group_id === g.id).map((m) => m.student_id);
  for (const s of who) out.set(`s:${s}`, cents);
  return out;
}

const inside = (d: string, r: { from: string; to: string }) => d >= r.from && d <= r.to;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const m2 = (cents: number) => (cents / 100).toFixed(2);
const stub = { weekday: (n: number) => `d${n}`, date: (s: string) => s, month: (s: string) => s, money: (c: number) => String(c), duration: (m: number) => String(m), time: (s: string) => s, relativeDay: (s: string) => s } as never;

/** The ranges the screens offer: weeks, months and years around every awkward date, plus the odd custom span. */
const RANGES = [
  ...['2027-12-26', '2027-12-27', '2028-01-01', '2028-01-31', '2028-02-29', '2028-03-01', '2028-02-05'].flatMap((anchor) => (['week', 'month', 'year'] as Period[]).map((p) => ({ name: `${p} of ${anchor}`, period: p, anchor, range: rangeOf(p, anchor) }))),
  { name: 'leap day only', period: undefined, anchor: '', range: { from: '2028-02-29', to: '2028-02-29' } },
  { name: 'everything', period: undefined, anchor: '', range: { from: '0000-01-01', to: '9999-12-31' } },
];

const SEEDS = Array.from({ length: 12 }, (_, i) => i + 1);

describe.each(SEEDS)('random ledger #%i', (seed) => {
  const w = world(seed);
  const { ledger, lessons } = w;

  it('every lesson charges exactly what the rules say, to exactly the right payers', () => {
    for (const l of lessons) {
      const got = new Map(ledger.charges[l.id].map((c) => [accountKey(c), c.cents]));
      expect(got, `${l.id} ${l.status} ${l.lesson_count} ${l.group_id}`).toEqual(expectedCharges(w, l));
    }
  });

  it('account balances are all-time charges minus all-time payments; payday payments touch no account', () => {
    const billed = new Map<string, number>();
    for (const l of lessons) for (const [k, c] of expectedCharges(w, l)) billed.set(k, (billed.get(k) ?? 0) + c);
    const paid = new Map<string, number>();
    for (const p of w.payments) if (p.student_id || p.group_id) paid.set(accountKey(p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! }), (paid.get(accountKey(p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! })) ?? 0) + p.amount_cents);
    const all = allTime(ledger);
    for (const a of all.accounts) {
      const k = accountKey(a.account);
      expect(a.balanceCents, k).toBe((billed.get(k) ?? 0) - (paid.get(k) ?? 0));
      expect(a.totalBilledCents, k).toBe(billed.get(k) ?? 0);
      expect(a.totalReceivedCents, k).toBe(paid.get(k) ?? 0);
    }
    expect(all.accounts.map((a) => accountKey(a.account)).sort()).toEqual([...new Set([...billed.keys(), ...paid.keys()])].sort());
    expect(all.outstandingCents).toBe(sum(all.accounts.map((a) => Math.max(0, a.balanceCents))));
    expect(all.receivedCents).toBe(sum(w.payments.map((p) => p.amount_cents))); // payday payments count as received, not as anybody's
  });

  describe.each(RANGES)('$name', ({ range, period, anchor }) => {
    const inRange = lessons.filter((l) => inside(l.date, range));
    const taught = inRange.filter((l) => l.status === 'done');
    const earned = sum(inRange.flatMap((l) => [...expectedCharges(w, l).values()]));
    const lessonTally = sum(taught.map((l) => l.lesson_count ?? 1));

    it('Earnings: earned, received, hours and lessons', () => {
      const s = summarize(ledger.lessons, ledger.charges, ledger.payments, range);
      expect(s.billedCents).toBe(earned);
      expect(earnedIn(ledger.lessons, ledger.charges, range)).toBe(earned);
      expect(s.receivedCents).toBe(sum(w.payments.filter((p) => inside(p.date, range)).map((p) => p.amount_cents)));
      expect(s.minutes).toBe(sum(taught.map((l) => l.duration_min))); // a group lesson is one lesson however many students it bills
      expect(s.lessons).toBe(lessonTally);
      // The per-account breakdown adds up to the total.
      expect(sum(s.accounts.map((a) => a.billedCents))).toBe(earned);
      expect(sum(s.accounts.map((a) => a.receivedCents))).toBe(sum(w.payments.filter((p) => inside(p.date, range) && (p.student_id || p.group_id)).map((p) => p.amount_cents)));
    });

    it("Today's week chip bills and counts like Earnings for the same lessons", () => {
      const week = weekSummary(inRange, ledger.charges);
      const s = summarize(ledger.lessons, ledger.charges, ledger.payments, range);
      expect(week).toEqual({ count: s.lessons, minutes: s.minutes, cents: s.billedCents });
    });

    it('every export format lists the range’s lessons and payments, and their amounts add up to Earnings and Received', () => {
      const exp = buildExport(ledger, { what: 'all', range, balances: true });
      const [lessonsTable, paymentsTable, summaryTable] = exp.tables;
      const expected = w.payments.filter((p) => inside(p.date, range));
      expect(lessonsTable.rows).toHaveLength(inRange.length);
      expect(paymentsTable.rows).toHaveLength(expected.length);
      const cents = (rows: (string | number | null)[][], at: number) => sum(rows.map((r) => Number(r[at])));
      const received = sum(expected.map((p) => p.amount_cents));
      expect(cents(lessonsTable.rows, 7)).toBe(earned);
      expect(cents(paymentsTable.rows, 2)).toBe(received);
      expect(cents(summaryTable.rows, 4)).toBe(earned); // billed per student and group
      expect(cents(summaryTable.rows, 5)).toBe(sum(expected.filter((p) => p.student_id || p.group_id).map((p) => p.amount_cents))); // a payday payment is nobody's
      expect(exp.figures).toMatchObject({ billedCents: earned, receivedCents: received, lessons: lessonTally });

      // CSV in both flavours: the amount column parsed back (a comma-decimal file reads the same after swapping the mark).
      const csv = (table: typeof lessonsTable, d: ',' | ';', at: number) => csvText(table, d).trim().split('\r\n').slice(1).map((r) => Math.round(Number(r.split(d)[at].replace(',', '.')) * 100));
      for (const d of [',', ';'] as const) {
        expect(csv(lessonsTable, d, 7).length).toBe(inRange.length);
        expect(sum(csv(lessonsTable, d, 7))).toBe(earned);
        expect(sum(csv(paymentsTable, d, 2))).toBe(received);
      }

      // JSON: cents are the same integers.
      const json = JSON.parse(jsonText(exp, { currency: 'USD', delimiter: ',', period: range, exportedAt: '', stem: '' }));
      expect(sum(json.lessons.map((l: { amountCents: number }) => l.amountCents))).toBe(earned);
      expect(sum(json.payments.map((p: { amountCents: number }) => p.amountCents))).toBe(received);

      // Excel: numbers in units, so the cells add up to the same totals.
      const [sheetL, sheetP] = readXlsx(xlsx(exp.tables, 'USD'));
      const units = (rows: (string | number | null)[][], at: number) => Math.round(sum(rows.slice(1).map((r) => Number(r[at]))) * 100);
      expect(sheetL.rows).toHaveLength(inRange.length + 1);
      expect(units(sheetL.rows, 7)).toBe(earned);
      expect(units(sheetP.rows, 2)).toBe(received);
    });

    it('one student’s or group’s export adds up to their own lessons, payments and balance', () => {
      const accounts = summarize(ledger.lessons, ledger.charges, ledger.payments, range).accounts;
      const owners: Account[] = [...w.students.map((s) => ({ studentId: s.id })), ...w.groups.map((g) => ({ groupId: g.id }))];
      for (const owner of owners) {
        const key = accountKey(owner);
        const a = accounts.find((x) => accountKey(x.account) === key);
        const [lessonsTable, paymentsTable, summaryTable] = buildExport(ledger, { what: 'all', range, owner, balances: true }).tables;
        // A student is charged their share of every lesson; a group's lessons are everything those lessons earned.
        const billed = sum(inRange.filter((l) => (owner.groupId ? l.group_id === owner.groupId : true)).map((l) => (owner.groupId ? sum([...expectedCharges(w, l).values()]) : (expectedCharges(w, l).get(key) ?? 0))));
        expect(sum(lessonsTable.rows.map((r) => Number(r[7]))), `${key} lessons`).toBe(billed);
        if (owner.studentId) expect(billed, key).toBe(a?.billedCents ?? 0);
        expect(sum(paymentsTable.rows.map((r) => Number(r[2]))), `${key} payments`).toBe(a?.receivedCents ?? 0);
        // The balance belongs to an account: a group billed per student has none.
        expect(summaryTable.rows.map((r) => [r[4], r[5], r[6]]), key).toEqual([[billed, a?.receivedCents ?? 0, a ? a.balanceCents : owner.groupId ? null : 0]]);
      }
    });

    if (period) {
      it('the chart bars add up to the period total, with no gap or overlap between them', () => {
        const bars = buckets(period, range, stub);
        expect(bars[0].from).toBe(range.from);
        expect(bars.at(-1)!.to).toBe(range.to);
        bars.slice(1).forEach((b, i) => expect(b.from, `bar ${i + 1} starts the day after the last`).toBe(addDays(bars[i].to, 1)));
        const cents = bars.map((b) => earnedIn(ledger.lessons, ledger.charges, b));
        expect(sum(cents)).toBe(earned);
        // Each bar holds exactly the lessons dated inside it.
        bars.forEach((b, i) => expect(cents[i]).toBe(sum(lessons.filter((l) => inside(l.date, b)).flatMap((l) => [...expectedCharges(w, l).values()]))));
      });

      it('prev / next walk contiguous, equally-typed periods', () => {
        const prev = rangeOf(period, shift(period, anchor, -1));
        const next = rangeOf(period, shift(period, anchor, 1));
        expect(addDays(prev.to, 1)).toBe(range.from);
        expect(addDays(range.to, 1)).toBe(next.from);
        expect(shift(period, shift(period, anchor, 1), -1) >= range.from).toBe(true);
        expect(rangeOf(period, shift(period, shift(period, anchor, 1), -1))).toEqual(range);
      });
    }
  });

  it('months add up to the year and weeks to the month-sized spans they tile', () => {
    const year = rangeOf('year', '2028-06-01');
    const total = summarize(ledger.lessons, ledger.charges, ledger.payments, year);
    const months = Array.from({ length: 12 }, (_, m) => rangeOf('month', `2028-${String(m + 1).padStart(2, '0')}-10`));
    expect(sum(months.map((r) => summarize(ledger.lessons, ledger.charges, ledger.payments, r).billedCents))).toBe(total.billedCents);
    expect(sum(months.map((r) => summarize(ledger.lessons, ledger.charges, ledger.payments, r).lessons))).toBe(total.lessons);
    expect(sum(months.map((r) => summarize(ledger.lessons, ledger.charges, ledger.payments, r).receivedCents))).toBe(total.receivedCents);
    expect(months[1]).toEqual({ from: '2028-02-01', to: '2028-02-29' });
    const w1 = startOfWeek('2028-01-01'); // a Saturday: its week began in 2027
    expect(w1).toBe('2027-12-27');
    expect(endOfMonth('2028-01-15')).toBe('2028-01-31');
    expect(startOfMonth('2028-03-31')).toBe('2028-03-01');
  });

  it('every account’s statement ends on that account’s balance at the end of the range, whatever came before', () => {
    const to = '2028-01-31';
    const fmt = (c: number) => formatMoney(c, 'USD');
    for (const a of allTime(ledger).accounts) {
      const html = statementHtml(ledger, a.account, { from: '2028-01-01', to }, { teacherName: '', currency: 'USD' });
      const key = /<div class="key"><span>[^<]*<\/span><strong>([^<]*)<\/strong>/.exec(html)![1];
      // Balance at `to` = charges dated ≤ to minus payments dated ≤ to, for this account only.
      const lessonsUpTo = ledger.lessons.filter((l) => l.date <= to);
      const billed = sum(lessonsUpTo.flatMap((l) => ledger.charges[l.id].filter((c) => accountKey(c) === accountKey(a.account)).map((c) => c.cents)));
      const paid = sum(ledger.payments.filter((p) => p.date <= to && (p.student_id || p.group_id) && accountKey(p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! }) === accountKey(a.account)).map((p) => p.amount_cents));
      expect(key.replace(/&#(\d+);/g, (_, c: string) => String.fromCharCode(Number(c)))).toBe(fmt(billed - paid));
    }
  });
});

describe('lesson tallies sum lesson_count', () => {
  it('a mixed week: hourly 1, block of 3, billed no-show 2 (not taught), cancelled 4', () => {
    const w = world(1);
    const row = (id: string, o: Partial<Lesson>): Lesson => ({ ...w.lessons[0], id, date: '2028-01-04', duration_min: 60, student_id: 's0', group_id: null, billable: 1, rate_cents: 1000, ...o });
    const ls = [row('a', { status: 'done', lesson_count: null }), row('b', { status: 'done', lesson_count: 3 }), row('c', { status: 'no_show', lesson_count: 2 }), row('d', { status: 'cancelled', lesson_count: 4 })];
    const ledger: Ledger = buildLedger(ls, [], [], [], w.students, w.groups, 1);
    const s = summarize(ledger.lessons, ledger.charges, ledger.payments, { from: '2028-01-01', to: '2028-01-31' });
    expect(s.lessons).toBe(1 + 3);
    expect(m2(s.billedCents)).toBe('60.00'); // hourly 60 min × $10, 3 × $10, billed no-show 2 × $10
  });
});
