import type { Range } from './charges';
import { addDays, fromISODate, toISODate } from './dates';

/** Payment id of the payday on `date`: deterministic, so devices settling the same payday write one row. */
export const paydayId = (date: string) => `payday:${date}`;
export const isPaydayId = (id: string) => id.startsWith('payday:');

/** Payday of the month at `index` (year × 12 + month): `day`, or the month's last day when it is shorter (31 = last day). */
function paydayAt(day: number, index: number): string {
  const y = Math.floor(index / 12);
  const m = index % 12;
  return toISODate(new Date(y, m, Math.min(day, new Date(y, m + 1, 0).getDate())));
}

const monthIndex = (date: string) => {
  const d = fromISODate(date);
  return d.getFullYear() * 12 + d.getMonth();
};

/**
 * Pay periods whose payday falls in [from, to]. A period is (previous payday, payday]: `from` is the day
 * after the previous payday, `to` the payday itself.
 */
export function payPeriods(paydayDay: number, from: string, to: string): Range[] {
  const out: Range[] = [];
  for (let i = monthIndex(from); ; i++) {
    const payday = paydayAt(paydayDay, i);
    if (payday > to) return out;
    if (payday >= from) out.push({ from: addDays(paydayAt(paydayDay, i - 1), 1), to: payday });
  }
}

/** The period that ends on the next payday strictly after `date`. */
export const nextPeriod = (paydayDay: number, date: string): Range => payPeriods(paydayDay, addDays(date, 1), addDays(date, 32))[0];

/** First day of the latest completed period, minus one: the default "since" when payday mode starts. */
export function startingSince(paydayDay: number, today: string): string {
  const last = payPeriods(paydayDay, addDays(today, -32), today).at(-1)!;
  return addDays(last.from, -1);
}

/** Never settle more than this many missed paydays (a year of silence is not back-filled). */
const MAX_PERIODS = 12;

/**
 * Paydays to record now: each payday in (since, today] with no payment yet, and what was earned in its
 * period. `done` = dates of every payday ever recorded, undone ones included (undo sticks); `live` = those
 * still standing. A payday earlier than a live one is covered already, and a period starts after the latest
 * live payday before it, so changing the payday day never counts a lesson twice.
 * Zero-earning periods record nothing.
 */
export function duePaydays(
  paydayDay: number,
  since: string,
  today: string,
  done: string[],
  live: string[],
  earned: (period: Range) => number,
): { date: string; cents: number }[] {
  const standing = [...live].sort();
  const out: { date: string; cents: number }[] = [];
  for (const p of payPeriods(paydayDay, addDays(since, 1), today).slice(-MAX_PERIODS)) {
    if (done.includes(p.to) || standing.some((d) => d >= p.to)) continue;
    const before = standing.filter((d) => d < p.to).at(-1);
    const cents = earned({ from: before && addDays(before, 1) > p.from ? addDays(before, 1) : p.from, to: p.to });
    if (cents > 0) {
      out.push({ date: p.to, cents });
      standing.push(p.to);
    }
  }
  return out;
}

/** What the current payday period holds so far: the open period's range, clipped to start after the latest recorded payday. */
export function openPeriod(paydayDay: number, today: string, done: string[]): Range {
  const next = nextPeriod(paydayDay, today);
  const before = [...done].sort().filter((d) => d <= today).at(-1);
  return before && addDays(before, 1) > next.from ? { from: addDays(before, 1), to: next.to } : next;
}

/**
 * Method of an auto-recorded payday. Its `amount_cents` is NOT meaningful (stored as 0): the amount is the
 * sum of its period's charges, computed live (`resolvePaydays`), so lessons that sync or are logged late are
 * counted. Editing the payday in the payment sheet stores a fixed amount and method 'payday' instead.
 */
export const PAYDAY_AUTO = 'payday_auto';

/** Method of an auto payday dropped because the payday schedule changed (tombstoned; not an undo). */
export const PAYDAY_RESET = 'payday_reset';

/** `payments` with every auto payday's amount replaced by what its period earned (`earned` sums charges in a date range). */
export function resolvePaydays<P extends { id: string; date: string; method: string; amount_cents: number }>(payments: P[], paydayDay: number, earned: (period: Range) => number): P[] {
  const dates = payments.filter((p) => isPaydayId(p.id)).map((p) => p.date).sort();
  return payments.map((p) => {
    if (!isPaydayId(p.id) || p.method !== PAYDAY_AUTO) return p;
    const before = dates.filter((d) => d < p.date).at(-1);
    const scheduled = nextPeriod(paydayDay, addDays(p.date, -1)).from;
    const from = before && addDays(before, 1) > scheduled ? addDays(before, 1) : scheduled;
    return { ...p, amount_cents: earned({ from, to: p.date }) };
  });
}
