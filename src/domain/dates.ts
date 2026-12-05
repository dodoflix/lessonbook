/** Local-date helpers. Dates are 'YYYY-MM-DD' strings in the device's wall-clock time; output follows the active app language. */
import { localeTag, t } from '@/i18n';

const p2 = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}

export const today = () => toISODate(new Date());

/** Parse 'YYYY-MM-DD' as local midnight (not UTC). */
export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(s: string, days: number): string {
  const d = fromISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** ISO weekday 1 (Mon) … 7 (Sun). */
export function isoWeekday(s: string): number {
  return fromISODate(s).getDay() || 7;
}

/** Monday of the week containing `s`. */
export const startOfWeek = (s: string) => addDays(s, 1 - isoWeekday(s));
export const startOfMonth = (s: string) => `${s.slice(0, 8)}01`;

export function endOfMonth(s: string): string {
  const d = fromISODate(startOfMonth(s));
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Current local time as 'HH:MM'. */
export function nowTime(): string {
  const d = new Date();
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** "Today", "Yesterday", "Tomorrow" (translated), else e.g. "Tue 4 Mar" in the active locale. */
export function relativeDay(s: string): string {
  const now = today();
  if (s === now) return t('common.days.today');
  if (s === addDays(now, -1)) return t('common.days.yesterday');
  if (s === addDays(now, 1)) return t('common.days.tomorrow');
  const d = fromISODate(s);
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' };
  if (d.getFullYear() !== new Date().getFullYear()) opts.year = 'numeric';
  return d.toLocaleDateString(localeTag(), opts);
}

/** Locale time from 'HH:MM', e.g. "4:30 PM" or, on a 24-hour clock, "09:30" (Turkish readers expect the leading zero). */
export function formatTime(hhmm: string): string {
  const [h, m] = hhmm.split(':').map(Number);
  const tag = localeTag();
  const clock24 = /^h2/.test(new Intl.DateTimeFormat(tag, { hour: 'numeric' }).resolvedOptions().hourCycle ?? ''); // h23 / h24; unknown (older engines) keeps the locale's own style
  return new Date(2000, 0, 1, h, m).toLocaleTimeString(tag, { hour: clock24 ? '2-digit' : 'numeric', minute: '2-digit' });
}

/** Long weekday name for ISO weekday 1..7. */
export function weekdayName(w: number, style: 'long' | 'short' = 'long'): string {
  return new Date(2024, 0, w).toLocaleDateString(localeTag(), { weekday: style }); // 2024-01-01 is a Monday
}

/** Locale date, e.g. "4 March 2026" / "4 Mart 2026". */
export function formatDate(s: string, style: 'long' | 'medium' = 'medium'): string {
  return fromISODate(s).toLocaleDateString(localeTag(), { day: 'numeric', month: style === 'long' ? 'long' : 'short', year: 'numeric' });
}

/** Locale month label, e.g. "March 2026" / "Mart 2026". */
export function formatMonth(s: string): string {
  return fromISODate(s).toLocaleDateString(localeTag(), { month: 'long', year: 'numeric' });
}
