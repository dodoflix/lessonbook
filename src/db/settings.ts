import { getLocales } from 'expo-localization';

import { save, useQuery } from './db';

/** Synced, user-facing preferences. Device-local state (sync target, tokens) lives in `meta`. */
export interface Settings {
  teacherName: string;
  currency: string; // ISO 4217
  defaultRateCents: number; // per hour, or per lesson when billingUnit = 'lesson'; 0 = unpaid by default
  durations: number[]; // quick-pick chips for hourly lesson lengths
  /** Teacher's character JSON (see src/features/avatar); null = default character. */
  teacherAvatar: string | null;
  /** 'hour': rates are per hour, lessons logged by duration. 'lesson': rates are per lesson, lessons logged by count. */
  billingUnit: 'hour' | 'lesson';
  /** Length of one lesson in minutes: the lesson length for lesson billing and the default duration for hourly. */
  lessonMinutes: number;
  /**
   * How the teacher gets paid. 'per_account': students/groups pay separately (balances per account).
   * 'payday': one payer (school, centre) pays everything on `paydayDay` each month (31 = last day).
   */
  payMode: 'per_account' | 'payday';
  paydayDay: number;
  /** Payday mode: only paydays after this date are settled; set when payday mode starts, cleared when it ends. */
  paydaySince: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  teacherName: '',
  currency: getLocales()[0]?.currencyCode ?? 'USD',
  defaultRateCents: 0,
  durations: [30, 45, 60, 90],
  teacherAvatar: null,
  billingUnit: 'hour',
  lessonMinutes: 60,
  payMode: 'per_account',
  paydayDay: 1,
  paydaySince: null,
};

/** Live settings merged over defaults. */
export function useSettings(): Settings {
  const rows = useQuery<{ id: string; value: string }>('SELECT id, value FROM settings WHERE deleted = 0');
  const s: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows ?? []) s[r.id] = JSON.parse(r.value);
  return s as unknown as Settings;
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  return save('settings', { id: key, value: JSON.stringify(value) });
}
