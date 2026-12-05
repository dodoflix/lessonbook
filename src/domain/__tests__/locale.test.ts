import { setLanguage } from '@/i18n';

import { formatDate, formatMonth, formatTime, relativeDay, weekdayName } from '../dates';
import { amountCents, currencySymbol, formatDuration, formatMoney, lessonAmountCents, parseMoney, resolveRate } from '../money';

afterAll(() => setLanguage('en'));

// What a teacher reads, per language: decimal and grouping marks, where the symbol sits, names of days and months.
const nbsp = /[\u00a0\u202f]/g;
const plain = (s: string) => s.replace(nbsp, ' ');

describe('money', () => {
  test.each([
    ['en', 4550, 'USD', '$45.50'],
    ['en', 125050, 'USD', '$1,250.50'],
    ['en', 0, 'USD', '$0.00'],
    ['en', -2500, 'EUR', '-€25.00'],
    ['en', 31750, 'TRY', '₺317.50'],
    ['en', 100, 'GBP', '£1.00'],
    ['tr', 4550, 'TRY', '₺45,50'],
    ['tr', 125050, 'TRY', '₺1.250,50'],
    ['tr', 0, 'TRY', '₺0,00'],
    ['tr', 4550, 'EUR', '€45,50'],
    ['tr', 4550, 'USD', '$45,50'],
    ['tr', -2500, 'TRY', '-₺25,00'],
  ] as const)('%s: %i cents in %s → %s', (lang, cents, currency, out) => {
    setLanguage(lang);
    expect(plain(formatMoney(cents, currency))).toBe(out);
  });

  test.each([['en'], ['tr']] as const)('%s: whatever is shown is read back by the amount field to the same cents', (lang) => {
    setLanguage(lang);
    for (const cents of [0, 1, 99, 100, 4550, 100000, 123456, 99999999]) {
      const shown = formatMoney(cents, 'USD');
      expect(parseMoney(shown), shown).toBe(cents);
    }
  });

  it('currency symbols', () => {
    setLanguage('en');
    expect([currencySymbol('USD'), currencySymbol('TRY'), currencySymbol('EUR')]).toEqual(['$', '₺', '€']);
    setLanguage('tr');
    expect([currencySymbol('USD'), currencySymbol('TRY'), currencySymbol('EUR')]).toEqual(['$', '₺', '€']);
  });

  it('durations read per language', () => {
    setLanguage('en');
    expect([45, 60, 90, 150, 5].map(formatDuration)).toEqual(['45m', '1h', '1h 30m', '2h 30m', '5m']);
    setLanguage('tr');
    expect([45, 60, 90, 150].map(formatDuration)).toEqual(['45 dk', '1 sa', '1 sa 30 dk', '2 sa 30 dk']);
  });
});

describe('what a lesson costs', () => {
  test.each([
    // [rate cents/h, minutes, cents]: always whole cents, halves round up
    [3500, 60, 3500],
    [3500, 45, 2625],
    [3500, 40, 2333], // 2333.33
    [3500, 50, 2917], // 2916.67
    [3333, 50, 2778],
    [100, 1, 2], // 1.67
    [50, 1, 1], // 0.83
    [30, 1, 1], // 0.5 rounds up
    [30, 2, 1],
    [1, 30, 1], // 0.5 rounds up
    [0, 90, 0],
    [6050, 90, 9075],
  ])('hourly %i¢/h × %i min = %i¢', (rate, minutes, cents) => {
    expect(amountCents(rate, minutes)).toBe(cents);
    expect(lessonAmountCents({ rate_cents: rate, duration_min: minutes, lesson_count: null })).toBe(cents);
  });

  test.each([
    [2550, 1, 2550],
    [2550, 2, 5100],
    [2550, 5, 12750],
    [0, 3, 0],
  ])('lesson-based %i¢ × %i = %i¢, whatever the minutes', (rate, count, cents) => {
    expect(lessonAmountCents({ rate_cents: rate, duration_min: 17, lesson_count: count })).toBe(cents);
    expect(lessonAmountCents({ rate_cents: rate, duration_min: 400, lesson_count: count })).toBe(cents);
  });

  it('the rate chain is student → group → default, and 0 is a real rate, not "unset"', () => {
    expect(resolveRate({ rate_cents: 5000 }, { rate_cents: 2000 }, 3000)).toBe(5000);
    expect(resolveRate({ rate_cents: null }, { rate_cents: 2000 }, 3000)).toBe(2000);
    expect(resolveRate(null, { rate_cents: 2000 }, 3000)).toBe(2000);
    expect(resolveRate({ rate_cents: null }, { rate_cents: null }, 3000)).toBe(3000);
    expect(resolveRate(null, null, 3000)).toBe(3000);
    expect(resolveRate({ rate_cents: 0 }, { rate_cents: 2000 }, 3000)).toBe(0); // free for this student
    expect(resolveRate({ rate_cents: null }, { rate_cents: 0 }, 3000)).toBe(0);
  });
});

describe('dates and times', () => {
  it('English', () => {
    setLanguage('en');
    expect(plain(formatDate('2026-12-04'))).toBe('Dec 4, 2026');
    expect(plain(formatDate('2026-12-04', 'long'))).toBe('December 4, 2026');
    expect(formatMonth('2026-12-31')).toBe('December 2026');
    expect(plain(formatTime('16:30'))).toBe('4:30 PM');
    expect(plain(formatTime('00:05'))).toBe('12:05 AM');
    expect(plain(formatTime('12:00'))).toBe('12:00 PM');
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => weekdayName(n))).toEqual(['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']);
    expect(weekdayName(7, 'short')).toBe('Sun');
  });

  it('Turkish', () => {
    setLanguage('tr');
    expect(plain(formatDate('2026-12-04'))).toBe('4 Ara 2026');
    expect(plain(formatDate('2026-12-04', 'long'))).toBe('4 Aralık 2026');
    expect(formatMonth('2026-03-01')).toBe('Mart 2026');
    expect(formatTime('16:30')).toBe('16:30');
    expect(formatTime('00:05')).toBe('00:05');
    expect(formatTime('09:30')).toBe('09:30'); // zero-padded 24-hour clock
    expect([1, 2, 3, 4, 5, 6, 7].map((n) => weekdayName(n))).toEqual(['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar']);
  });

  it('relative days: today / yesterday / tomorrow are words, anything else a short date', () => {
    setLanguage('en');
    const now = new Date();
    const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const at = (n: number) => iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + n));
    expect([relativeDay(at(0)), relativeDay(at(-1)), relativeDay(at(1))]).toEqual(['Today', 'Yesterday', 'Tomorrow']);
    expect(relativeDay(at(3))).not.toMatch(/Today|Yesterday|Tomorrow/);
    setLanguage('tr');
    expect([relativeDay(at(0)), relativeDay(at(-1)), relativeDay(at(1))]).toEqual(['Bugün', 'Dün', 'Yarın']);
  });
});
