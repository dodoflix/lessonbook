import { toISODate } from '@/domain/dates';

import { dateFromValue, defaultTime, is24HourLocale, timeFromValue, timeToValue } from '../pickerValue';

// Run under TZ=America/New_York too: 2026-03-08 has no 02:00–03:00 and 2026-11-01 repeats 01:00.
describe('dateFromValue', () => {
  it.each(['2026-03-08', '2026-11-01', '2026-02-28', '2024-02-29', '2026-12-31', '2026-01-01'])('round-trips %s at local noon', (v) => {
    const d = dateFromValue(v);
    expect(toISODate(d)).toBe(v);
    expect(d.getHours()).toBe(12);
  });
  it.each(['', '2026-02-30', '2026-2-3', 'abc', '2026-13-01'])('falls back for %j', (v) => {
    const fallback = new Date(2001, 4, 5);
    expect(dateFromValue(v, fallback)).toBe(fallback);
  });
});

describe('timeFromValue / timeToValue', () => {
  it.each(['00:00', '00:05', '02:30', '12:00', '13:45', '23:55'])('round-trips %s', (v) => expect(timeToValue(timeFromValue(v))).toBe(v));
  it('falls back to the default time for junk', () => {
    for (const v of [null, '', '24:00', '12:60', '9:5', 'abc']) expect(timeToValue(timeFromValue(v))).toMatch(/^\d\d:\d\d$/);
  });
  it('zero-pads', () => expect(timeToValue(new Date(2000, 0, 1, 7, 5))).toBe('07:05'));
});

describe('defaultTime', () => {
  const at = (h: number, m: number, interval?: number) => defaultTime(interval, new Date(2026, 0, 1, h, m));
  it('rounds up to the next interval', () => {
    expect(at(10, 2)).toBe('10:05');
    expect(at(10, 5)).toBe('10:05');
    expect(at(10, 56, 15)).toBe('11:00');
  });
  it('wraps past midnight', () => expect(at(23, 58)).toBe('00:00'));
});

describe('is24HourLocale', () => {
  it('tells 24h from 12h locales', () => {
    expect(is24HourLocale('tr-TR')).toBe(true);
    expect(is24HourLocale('en-GB')).toBe(true);
    expect(is24HourLocale('en-US')).toBe(false);
  });
});
