import { getLocales } from 'expo-localization';

import { save, useQuery } from './db';

/** Synced, user-facing preferences. Device-local state (sync target, tokens) lives in `meta`. */
export interface Settings {
  teacherName: string;
  currency: string; // ISO 4217
  defaultRateCents: number; // per hour; 0 = unpaid by default
  defaultDurationMin: number;
  durations: number[]; // quick-pick chips in the lesson logger
  /** Teacher's character JSON (see src/features/avatar); null = default character. */
  teacherAvatar: string | null;
}

export const DEFAULT_SETTINGS: Settings = {
  teacherName: '',
  currency: getLocales()[0]?.currencyCode ?? 'USD',
  defaultRateCents: 0,
  defaultDurationMin: 60,
  durations: [30, 45, 60, 90],
  teacherAvatar: null,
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
