import { useSyncExternalStore } from 'react';

import { query, save, subscribe } from './db';

const EURO = 'AT BE CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK';
/** Best-effort default from the browser's region; the user changes it in Settings. */
function deviceCurrency(): string {
  const region = navigator.language.split('-')[1]?.toUpperCase() ?? (navigator.language.startsWith('tr') ? 'TR' : '');
  if (region === 'TR') return 'TRY';
  if (region === 'GB') return 'GBP';
  return EURO.includes(region) && region ? 'EUR' : 'USD';
}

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
  currency: deviceCurrency(),
  defaultRateCents: 0,
  durations: [30, 45, 60, 90],
  teacherAvatar: null,
  billingUnit: 'hour',
  lessonMinutes: 60,
  payMode: 'per_account',
  paydayDay: 1,
  paydaySince: null,
};

const SQL = 'SELECT id, value FROM settings WHERE deleted = 0';

// Settings live in one store that is loaded before the first screen (`loadSettings`, from boot) and refreshed on every
// data change, so a screen never renders (or lets the user tap) the defaults while the saved values are still on their way.
let current: Settings = DEFAULT_SETTINGS;
let currentKey = '';
let requested = 0;
const listeners = new Set<() => void>();

/** Read the saved settings now and whenever data changes. Resolves once the store holds them. */
export async function loadSettings(): Promise<void> {
  const mine = ++requested;
  const rows = await query<{ id: string; value: string }>(SQL);
  if (mine !== requested) return; // a newer read is on its way
  const key = JSON.stringify(rows);
  if (key === currentKey) return;
  currentKey = key;
  const next: Record<string, unknown> = { ...DEFAULT_SETTINGS };
  for (const r of rows) next[r.id] = JSON.parse(r.value);
  current = next as unknown as Settings;
  listeners.forEach((fn) => fn());
}

subscribe(() => void loadSettings().catch((e) => e.message !== 'Database closed' && console.error('settings', e)));

const watch = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** Live settings merged over defaults. */
export function useSettings(): Settings {
  return useSyncExternalStore(watch, () => current);
}

export function setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
  return save('settings', { id: key, value: JSON.stringify(value) });
}
