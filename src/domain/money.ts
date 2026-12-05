import type { Group, Student } from '@/db/schema';
import { localeTag, t } from '@/i18n';

/** Charge for a lesson of `durationMin` at `rateCents` per hour, rounded to whole cents. */
export function amountCents(rateCents: number, durationMin: number): number {
  return Math.round((rateCents * durationMin) / 60);
}

/**
 * What one lesson earns per payer. Lesson-based lessons (`lesson_count` set) cost rate × count, where the
 * rate is per lesson; hourly lessons cost rate × duration, where the rate is per hour.
 */
export function lessonAmountCents(l: { rate_cents: number; duration_min: number; lesson_count: number | null }): number {
  return l.lesson_count === null ? amountCents(l.rate_cents, l.duration_min) : l.rate_cents * l.lesson_count;
}

/** How many lessons a row stands for: its `lesson_count`, 1 for an hourly lesson. Every displayed lesson tally sums this, never counts rows. */
export const lessonsIn = (l: { lesson_count: number | null }) => l.lesson_count ?? 1;

/** Lessons that fit `durationMin` (at least 1); used to prefill the count from a scheduled session's length. */
export const lessonCountFor = (durationMin: number, lessonMinutes: number) => Math.max(1, Math.round(durationMin / lessonMinutes));

/** Quick-pick lengths for hourly logging, always including the default length. */
export const durationChips = (durations: number[], lessonMinutes: number) =>
  [...new Set([...durations, lessonMinutes])].sort((a, b) => a - b);

/** Rate precedence: student override → group/course rate → global default. */
export function resolveRate(
  student: Pick<Student, 'rate_cents'> | null | undefined,
  group: Pick<Group, 'rate_cents'> | null | undefined,
  defaultRateCents: number,
): number {
  return student?.rate_cents ?? group?.rate_cents ?? defaultRateCents;
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Currency in the active locale, e.g. formatMoney(4550, 'EUR') → "€45.50" (en) / "€45,50" (tr). */
export function formatMoney(cents: number, currency: string): string {
  const key = `${localeTag()}|${currency}`;
  let f = formatters.get(key);
  if (!f) {
    try {
      // narrowSymbol: "₺" / "$" / "€" in every locale instead of "TRY 12.00" in en-US.
      f = new Intl.NumberFormat(localeTag(), { style: 'currency', currency, currencyDisplay: 'narrowSymbol' });
    } catch {
      f = new Intl.NumberFormat(localeTag(), { style: 'currency', currency }); // engines without narrowSymbol
    }
    formatters.set(key, f);
  }
  return withSymbol(f.format(cents / 100), currency);
}

// Hermes (iOS/Android) ignores narrowSymbol and prints "TRY 12.00"; swap the code for the familiar symbol.
const SYMBOLS: Record<string, string> = {
  TRY: '₺', USD: '$', EUR: '€', GBP: '£', JPY: '¥', CNY: '¥', INR: '₹', KRW: '₩', BRL: 'R$', ZAR: 'R',
  CAD: '$', AUD: '$', NZD: '$', SGD: '$', MXN: '$', PLN: 'zł', SEK: 'kr', NOK: 'kr', DKK: 'kr', CHF: 'CHF',
};

/** Replace an ISO code in formatted money with its symbol ("TRY 317.50" → "₺317.50", "317,50 TRY" → "317,50 ₺"). */
export function withSymbol(formatted: string, currency: string): string {
  const sym = SYMBOLS[currency];
  if (!sym || sym === currency || !formatted.includes(currency)) return formatted;
  // Prefix "TRY 317.50" drops the gap ("₺317.50"); suffix "317,50 TRY" keeps its own ("317,50 ₺").
  return formatted.replace(new RegExp(`${currency}[\\s\\u00a0]?`), sym);
}

/**
 * Parse typed amounts into cents using the active locale's decimal mark: en "1,500.50", tr "1.500,50".
 * The other mark counts as a thousands separator only when followed by groups of exactly three digits,
 * so habits like "45.5" in Turkish or "45,5" in English still read as decimals. null when not a number.
 */
export function parseMoney(input: string): number | null {
  let s = input.replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return null;
  const dec = (1.1).toLocaleString(localeTag()).replace(/\d/g, '')[0] ?? '.'; // not formatToParts: missing on Hermes
  const other = dec === ',' ? '.' : ',';
  if (s.includes(dec)) {
    s = s.split(other).join('');
  } else if (s.includes(other)) {
    const parts = s.split(other);
    const grouped = parts.slice(1).every((p) => p.length === 3);
    s = grouped ? parts.join('') : `${parts.slice(0, -1).join('')}.${parts.at(-1)}`;
  }
  const n = Number(s.replace(dec, '.'));
  return Number.isFinite(n) ? Math.round(n * 100) : null;
}

/** "1h 30m", "45m", "2h" (en) / "1 sa 30 dk" (tr). */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return t('common.duration.m', { m });
  return m ? t('common.duration.hm', { h, m }) : t('common.duration.h', { h });
}

/** Currency symbol in the active locale, e.g. "₺", "$", "€" (falls back to the code). */
export function currencySymbol(currency: string): string {
  return formatMoney(0, currency).replace(/[\d.,\s\u00a0\u202f-]/g, '') || currency;
}
