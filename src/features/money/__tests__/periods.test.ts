import { buckets, periodLabel, rangeOf, shift } from '../periods';

const f = { weekday: (n: number, style?: string) => `wd${n}${style === 'short' ? 's' : ''}`, date: (s: string) => `D(${s})`, month: (s: string) => `M(${s.slice(0, 7)})` } as never;

describe('rangeOf', () => {
  test.each([
    // Monday–Sunday, whatever day of the week you stand on
    ['week', '2026-12-06', '2026-11-30', '2026-12-06'], // Sunday is the last day, not the first of the next week
    ['week', '2026-12-07', '2026-12-07', '2026-12-13'], // Monday starts a new week
    ['week', '2026-12-04', '2026-11-30', '2026-12-06'],
    ['week', '2027-01-01', '2026-12-28', '2027-01-03'], // across the year end
    ['week', '2028-02-29', '2028-02-28', '2028-03-05'], // leap day
    ['month', '2026-12-31', '2026-12-01', '2026-12-31'],
    ['month', '2027-02-28', '2027-02-01', '2027-02-28'],
    ['month', '2028-02-01', '2028-02-01', '2028-02-29'],
    ['month', '2100-02-10', '2100-02-01', '2100-02-28'], // 2100 is not a leap year
    ['year', '2028-02-29', '2028-01-01', '2028-12-31'],
    ['year', '2026-01-01', '2026-01-01', '2026-12-31'],
  ] as const)('%s of %s = %s … %s', (period, anchor, from, to) => {
    expect(rangeOf(period, anchor)).toEqual({ from, to });
  });
});

describe('shift', () => {
  test.each([
    ['week', '2026-12-31', 1, '2027-01-07'],
    ['week', '2026-01-03', -1, '2025-12-27'],
    ['month', '2026-01-31', 1, '2026-02-01'], // not "Feb 31 → Mar 3"
    ['month', '2026-03-31', -1, '2026-02-01'],
    ['month', '2026-12-15', 1, '2027-01-01'],
    ['month', '2026-01-15', -1, '2025-12-01'],
    ['year', '2028-02-29', 1, '2029-01-01'],
    ['year', '2026-06-30', -1, '2025-01-01'],
  ] as const)('%s %s %i → %s', (period, anchor, dir, next) => {
    expect(shift(period, anchor, dir)).toBe(next);
  });

  it('stepping forward then back lands in the same period, from any day', () => {
    for (const p of ['week', 'month', 'year'] as const) {
      for (const a of ['2026-01-31', '2026-03-31', '2028-02-29', '2026-12-31', '2027-01-01', '2026-12-07', '2026-12-06']) {
        expect(rangeOf(p, shift(p, shift(p, a, 1), -1))).toEqual(rangeOf(p, a));
      }
    }
  });
});

describe('periodLabel', () => {
  it('names a month, a year and a Monday–Sunday span', () => {
    expect(periodLabel('month', '2026-12-31', f)).toBe('M(2026-12)');
    expect(periodLabel('year', '2026-12-31', f)).toBe('2026');
    expect(periodLabel('week', '2026-12-06', f)).toBe('D(2026-11-30) – D(2026-12-06)');
  });
});

describe('buckets', () => {
  const edges = (p: 'week' | 'month' | 'year', anchor: string) => buckets(p, rangeOf(p, anchor), f).map((b) => `${b.from}…${b.to}`);

  it('a week has seven day bars labelled by weekday', () => {
    const bars = buckets('week', rangeOf('week', '2026-12-04'), f);
    expect(bars.map((b) => b.from)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
    expect(bars.every((b) => b.from === b.to)).toBe(true);
    expect(bars.map((b) => b.label)).toEqual(['wd1s', 'wd2s', 'wd3s', 'wd4s', 'wd5s', 'wd6s', 'wd7s']);
  });

  it('a month is cut into Monday weeks, the first and last clipped to the month', () => {
    expect(edges('month', '2026-12-10')).toEqual(['2026-12-01…2026-12-06', '2026-12-07…2026-12-13', '2026-12-14…2026-12-20', '2026-12-21…2026-12-27', '2026-12-28…2026-12-31']);
    // February 2027 begins on a Monday and ends on a Sunday: exactly four whole weeks, nothing clipped.
    expect(edges('month', '2027-02-10')).toEqual(['2027-02-01…2027-02-07', '2027-02-08…2027-02-14', '2027-02-15…2027-02-21', '2027-02-22…2027-02-28']);
    // A month that starts on a Sunday: the first bar is a single day.
    expect(edges('month', '2026-11-10')[0]).toBe('2026-11-01…2026-11-01');
    expect(edges('month', '2026-11-10').at(-1)).toBe('2026-11-30…2026-11-30');
  });

  it('a month’s week bars are labelled with the day the bar starts, not the Monday before it', () => {
    expect(buckets('month', rangeOf('month', '2026-12-10'), f).map((b) => b.label)).toEqual(['1', '7', '14', '21', '28']);
  });

  it('a year is twelve calendar months, February with 28 or 29 days', () => {
    const y26 = edges('year', '2026-05-05');
    expect(y26).toHaveLength(12);
    expect(y26[1]).toBe('2026-02-01…2026-02-28');
    expect(edges('year', '2028-05-05')[1]).toBe('2028-02-01…2028-02-29');
    expect(y26[0]).toBe('2026-01-01…2026-01-31');
    expect(y26[11]).toBe('2026-12-01…2026-12-31');
  });

  it('bars tile every range with no gap or overlap (all months of several years)', () => {
    for (let y = 2026; y <= 2029; y++) {
      for (let m = 1; m <= 12; m++) {
        const range = rangeOf('month', `${y}-${String(m).padStart(2, '0')}-01`);
        const bars = buckets('month', range, f);
        expect(bars[0].from).toBe(range.from);
        expect(bars.at(-1)!.to).toBe(range.to);
        for (let i = 1; i < bars.length; i++) expect(new Date(`${bars[i].from}T00:00:00Z`).getTime() - new Date(`${bars[i - 1].to}T00:00:00Z`).getTime()).toBe(86_400_000);
      }
    }
  });
});
