import { setLanguage } from '@/i18n';

import { parseMoney, withSymbol } from '../money';

afterAll(() => setLanguage('en'));

test.each([
  ['45', 4500],
  ['45.5', 4550],
  ['1,500', 150000],
  ['1,500.50', 150050],
  ['45,5', 4550], // comma decimal habit
  ['$ 40', 4000],
  ['', null],
  ['abc', null],
])('en: %s → %s', (input, cents) => {
  setLanguage('en');
  expect(parseMoney(input)).toBe(cents);
});

test.each([
  ['750', 75000],
  ['1.500', 150000],
  ['1.500,50', 150050],
  ['45,5', 4550],
  ['45.5', 4550], // dot decimal habit
  ['₺ 1.250.000', 125000000],
])('tr: %s → %s', (input, cents) => {
  setLanguage('tr');
  expect(parseMoney(input)).toBe(cents);
});

test.each([
  ['TRY 317.50', 'TRY', '₺317.50'],
  ['TRY\u00a0317.50', 'TRY', '₺317.50'],
  ['317,50 TRY', 'TRY', '317,50 ₺'],
  ['-USD 5.00', 'USD', '-$5.00'],
  ['€5.00', 'EUR', '€5.00'],
  ['CHF 5.00', 'CHF', 'CHF 5.00'],
])('withSymbol(%s) → %s', (formatted, currency, out) => {
  expect(withSymbol(formatted, currency)).toBe(out);
});
