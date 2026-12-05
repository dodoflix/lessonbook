import { type Range } from '../charges';
import { addDays } from '../dates';
import { duePaydays, nextPeriod, payPeriods, PAYDAY_AUTO, paydayId, resolvePaydays, startingSince } from '../payday';

const dim = (y: number, m: number) => new Date(y, m, 0).getDate(); // days in month m (1-12)
const days = (r: Range) => Math.round((Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`)) / 86_400_000) + 1;
/** The payday of month (y, m) by the written rule: `day`, or the month's last day when it is shorter. */
const paydayIn = (day: number, y: number, m: number) => `${y}-${String(m).padStart(2, '0')}-${String(Math.min(day, dim(y, m))).padStart(2, '0')}`;

const FROM = '2027-01-01';
const TO = '2029-12-31';
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

describe.each(DAYS)('payday on day %i, 2027–2029 (2028 is a leap year)', (day) => {
  const periods = payPeriods(day, FROM, TO);

  it('has one payday per month, on the rule’s date, and the periods tile time without gaps', () => {
    expect(periods).toHaveLength(36);
    periods.forEach((p, i) => {
      const y = 2027 + Math.floor(i / 12);
      const m = (i % 12) + 1;
      expect(p.to).toBe(paydayIn(day, y, m));
      if (i) expect(p.from).toBe(addDays(periods[i - 1].to, 1));
      expect(days(p)).toBeGreaterThanOrEqual(28);
      expect(days(p)).toBeLessThanOrEqual(31);
    });
  });

  it('every date belongs to exactly one period, and the next payday after it is the end of that period', () => {
    for (let d = '2027-02-01'; d < '2029-11-30'; d = addDays(d, 1)) {
      expect(periods.filter((p) => d >= p.from && d <= p.to), d).toHaveLength(1);
      const next = nextPeriod(day, d); // strictly after d
      expect(next.to > d).toBe(true);
      expect(next.from).toBe(addDays(periods.filter((p) => p.to <= d).at(-1)!.to, 1));
      expect(next.from <= addDays(d, 1)).toBe(true);
    }
  });

  it('settling day by day records each payday once, with its whole period, and each lesson once', () => {
    // One lesson (100 cents) on every day, so a period is worth its length.
    const earned = (r: Range) => days(r) * 100;
    const start = '2027-03-10';
    const since = startingSince(day, start);
    const done: string[] = [];
    const rows: { id: string; date: string; method: string; amount_cents: number }[] = [];
    for (let today = start; today <= '2028-12-31'; today = addDays(today, 1)) {
      for (const p of duePaydays(day, since, today, done, done, earned)) {
        done.push(p.date);
        rows.push({ id: paydayId(p.date), date: p.date, method: PAYDAY_AUTO, amount_cents: 0 });
      }
    }
    const resolved = resolvePaydays(rows, day, earned);
    // Together the paydays cover (since, last payday] exactly once.
    const last = resolved.at(-1)!.date;
    expect(resolved.reduce((s, r) => s + r.amount_cents, 0)).toBe(days({ from: addDays(since, 1), to: last }) * 100);
    resolved.forEach((r, i) => expect(r.amount_cents).toBe(days({ from: i ? addDays(resolved[i - 1].date, 1) : addDays(since, 1), to: r.date }) * 100));
    // Paydays recorded = paydays that came since `since`, no gaps.
    expect(resolved.map((r) => r.date)).toEqual(payPeriods(day, addDays(since, 1), '2028-12-31').map((p) => p.to));
  });
});

describe('changing the payday day never counts a day twice', () => {
  const COMBOS: [number, number][] = [[1, 15], [15, 1], [31, 15], [15, 31], [28, 29], [31, 30], [1, 31], [10, 25]];
  test.each(COMBOS)('from day %i to day %i, with a confirmed payday kept from the old schedule', (oldDay, newDay) => {
    const probe: Range[] = [];
    const earned = (r: Range) => (probe.push(r), days(r));
    const start = '2027-06-20';
    const since = startingSince(oldDay, start);
    // The old schedule recorded paydays up to the end of 2027-09; the teacher confirmed (fixed) the last of them.
    const old = duePaydays(oldDay, since, '2027-09-30', [], [], earned).map((p) => ({ id: paydayId(p.date), date: p.date, method: PAYDAY_AUTO, amount_cents: 0 }));
    const kept = { ...old.at(-1)!, method: 'payday', amount_cents: 12345 };
    // New schedule: the unconfirmed auto rows are dropped; settle again up to the end of 2028 from the same `since`.
    const done = [kept.date];
    const fresh = duePaydays(newDay, since, '2028-12-31', done, done, earned).map((p) => ({ id: paydayId(p.date), date: p.date, method: PAYDAY_AUTO, amount_cents: 0 }));
    probe.length = 0;
    const rows = [kept, ...fresh].sort((a, b) => a.date.localeCompare(b.date));
    const resolved = resolvePaydays(rows, newDay, earned);
    const ranges = rows.filter((r) => r.method === PAYDAY_AUTO).map((r, i) => ({ r, range: probe[i] })); // resolvePaydays asks for the auto rows only, in order
    // Every auto period ends on its payday, begins after the previous payday row, and no two overlap.
    for (const { r, range } of ranges) {
      expect(range.to).toBe(r.date);
      const before = rows.filter((x) => x.date < r.date).at(-1);
      if (before) expect(range.from > before.date).toBe(true);
    }
    const sorted = ranges.map((x) => x.range).sort((a, b) => a.from.localeCompare(b.from));
    sorted.forEach((x, i) => i && expect(x.from > sorted[i - 1].to).toBe(true));
    expect(resolved.find((r) => r.id === kept.id)!.amount_cents).toBe(12345); // a confirmed payday keeps its typed amount
    expect(new Set(resolved.map((r) => r.date)).size).toBe(resolved.length);
  });
});
