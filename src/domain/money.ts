import type { Group, Student } from '@/db/schema';
import { localeTag, t } from '@/i18n';

/** Charge for a lesson of `durationMin` at `rateCents` per hour, rounded to whole cents. */
export function amountCents(rateCents: number, durationMin: number): number {
  return Math.round((rateCents * durationMin) / 60);
}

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
    f = new Intl.NumberFormat(localeTag(), { style: 'currency', currency });
    formatters.set(key, f);
  }
  return f.format(cents / 100);
}

/** Parse user input like "45", "45.5", "45,50" into cents; null when not a number. */
export function parseMoney(input: string): number | null {
  const n = Number(input.replace(/[^\d.,-]/g, '').replace(',', '.'));
  return input.trim() === '' || !Number.isFinite(n) ? null : Math.round(n * 100);
}

/** "1h 30m", "45m", "2h" (en) / "1 sa 30 dk" (tr). */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return t('common.duration.m', { m });
  return m ? t('common.duration.hm', { h, m }) : t('common.duration.h', { h });
}
