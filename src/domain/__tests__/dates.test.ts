import { addDays, endOfMonth, fromISODate, isoWeekday, startOfMonth, startOfWeek, toISODate } from '../dates';

// Dates are floating local strings, so the arithmetic must give the same answer wherever the device is,
// including zones whose clocks skip or repeat an hour around midnight (Sao Paulo used to switch at 00:00).
const ZONES = ['UTC', 'Europe/Istanbul', 'America/New_York', 'America/Sao_Paulo', 'Australia/Lord_Howe', 'Asia/Kolkata'];
const zone = process.env.TZ;
afterAll(() => {
  process.env.TZ = zone;
});

// Independent calendar: days since 1970-01-01 (proleptic Gregorian, civil-from-days algorithm), no Date involved.
function daysFromCivil(y: number, m: number, d: number) {
  y -= m <= 2 ? 1 : 0;
  const era = Math.floor(y / 400);
  const yoe = y - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}
const days = (s: string) => daysFromCivil(...(s.split('-').map(Number) as [number, number, number]));
const weekdayOf = (s: string) => ((((days(s) + 3) % 7) + 7) % 7) + 1; // 1970-01-01 was a Thursday (ISO 4)

const EDGES = ['2024-02-28', '2024-02-29', '2024-03-01', '2026-12-31', '2027-01-01', '2028-02-29', '2100-02-28', '2100-03-01', '2026-03-29', '2026-10-25', '2026-11-01', '2018-11-04', '2018-10-14'];

describe.each(ZONES)('in %s', (tz) => {
  beforeAll(() => {
    process.env.TZ = tz;
  });

  it('round-trips every date of five years through Date and back', () => {
    for (let s = '2024-01-01'; s < '2029-01-01'; s = addDays(s, 1)) expect(toISODate(fromISODate(s))).toBe(s);
  });

  it('addDays moves exactly one calendar day, over DST changes, month ends and leap days', () => {
    let s = '2024-01-01';
    for (let i = 0; i < 366 * 5; i++) {
      const next = addDays(s, 1);
      expect(days(next) - days(s), `${s} → ${next}`).toBe(1);
      s = next;
    }
    for (const e of EDGES) {
      expect(days(addDays(e, 7)) - days(e)).toBe(7);
      expect(days(addDays(e, -400)) - days(e)).toBe(-400);
      expect(addDays(addDays(e, 40), -40)).toBe(e);
    }
  });

  it('isoWeekday is 1 (Mon) … 7 (Sun) and agrees with an independent calendar', () => {
    for (const e of [...EDGES, '2026-12-04', '2026-12-06', '2026-12-07']) expect(isoWeekday(e), e).toBe(weekdayOf(e));
    expect(isoWeekday('2026-12-06')).toBe(7);
    expect(isoWeekday('2026-12-07')).toBe(1);
  });

  it('startOfWeek is the Monday on or before, in the same or previous month and year', () => {
    expect(startOfWeek('2026-12-04')).toBe('2026-11-30');
    expect(startOfWeek('2026-11-30')).toBe('2026-11-30');
    expect(startOfWeek('2026-12-06')).toBe('2026-11-30'); // Sunday belongs to the week that began on Monday
    expect(startOfWeek('2027-01-01')).toBe('2026-12-28');
    expect(startOfWeek('2028-03-01')).toBe('2028-02-28');
    for (const e of EDGES) {
      const monday = startOfWeek(e);
      expect(weekdayOf(monday)).toBe(1);
      expect(days(e) - days(monday)).toBeGreaterThanOrEqual(0);
      expect(days(e) - days(monday)).toBeLessThanOrEqual(6);
    }
  });

  it('start and end of month: 28/29/30/31 days, leap years, century rule', () => {
    const last = (s: string) => Number(endOfMonth(s).slice(8));
    expect([last('2026-01-15'), last('2026-02-15'), last('2026-04-15'), last('2024-02-01'), last('2100-02-01'), last('2000-02-01')]).toEqual([31, 28, 30, 29, 28, 29]);
    expect(startOfMonth('2026-12-31')).toBe('2026-12-01');
    expect(endOfMonth('2026-12-01')).toBe('2026-12-31');
    expect(addDays(endOfMonth('2026-12-01'), 1)).toBe('2027-01-01');
  });
});
