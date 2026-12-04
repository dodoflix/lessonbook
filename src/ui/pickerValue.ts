/** Value converters shared by DateField / TimeField: 'YYYY-MM-DD' and 'HH:MM' strings ⇄ the Date objects native pickers speak. All local time. */
import { fromISODate, toISODate } from '@/domain/dates';

const p2 = (n: number) => String(n).padStart(2, '0');
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface DateFieldProps {
  label?: string;
  /** Spoken label when `label` is not shown. */
  accessibilityLabel?: string;
  value: string;
  onChange: (date: string) => void;
  /** 'YYYY-MM-DD' bounds, inclusive. */
  min?: string;
  max?: string;
  /** Open the picker on mount where the platform allows it (Android dialog, browser popup). */
  autoOpen?: boolean;
}

export interface TimeFieldProps {
  label?: string;
  accessibilityLabel?: string;
  value: string | null;
  onChange: (time: string | null) => void;
  /** Minutes between choices (iOS wheel, web step). Default 5. */
  minuteInterval?: 1 | 5 | 10 | 15 | 30;
  /** Allow removing the time (shows a clear button). */
  clearable?: boolean;
  autoOpen?: boolean;
}

/** 'YYYY-MM-DD' → local noon (Android's Material calendar works in UTC: midnight would show the previous day east of Greenwich); anything that is not a real calendar date → `fallback` (now). */
export function dateFromValue(v: string, fallback: Date = new Date()): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = fromISODate(v);
    d.setHours(12);
    if (toISODate(d) === v) return d;
  }
  return fallback;
}

/** 'HH:MM' → a Date carrying that wall-clock time. Anchored on 2000-01-01, which has no DST gap, so every HH:MM exists. Invalid → the default time. */
export function timeFromValue(v: string | null, interval = 5): Date {
  const m = TIME.exec(v ?? '') ?? TIME.exec(defaultTime(interval))!;
  return new Date(2000, 0, 1, Number(m[1]), Number(m[2]));
}

export function timeToValue(d: Date): string {
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

/** The next `interval` boundary from now ('10:02' → '10:05'), wrapping past midnight. */
export function defaultTime(interval = 5, now: Date = new Date()): string {
  const m = (Math.ceil((now.getHours() * 60 + now.getMinutes()) / interval) * interval) % 1440;
  return `${p2(Math.floor(m / 60))}:${p2(m % 60)}`;
}

/**
 * Whether the locale writes 24-hour time. Hermes has no formatToParts, so look for an hour above 12 in the output;
 * 17:00 stays above 12 even if Intl's historical time zone shifts it by an hour (it does on Hermes for year 2000).
 */
export function is24HourLocale(tag: string): boolean {
  return /\b(1[3-9]|2[0-3])\b/.test(new Date(2000, 0, 1, 17).toLocaleTimeString(tag));
}
