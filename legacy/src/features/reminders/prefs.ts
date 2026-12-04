import { useSyncExternalStore } from 'react';

import { getMeta, setMeta } from '@/db/db';

import { BEFORE_OPTIONS, DEFAULT_PREFS, type Prefs } from './types';

const KEY = 'reminders.prefs';
let prefs: Prefs = DEFAULT_PREFS;
const listeners = new Set<() => void>();

export const getPrefs = () => prefs;

export function usePrefs(): Prefs {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getPrefs,
  );
}

/** Read the saved preferences (call once after openDb). Unknown or corrupt values fall back to defaults. */
export async function loadPrefs() {
  try {
    const saved = JSON.parse((await getMeta(KEY)) ?? '{}');
    prefs = {
      before: BEFORE_OPTIONS.includes(saved.before) ? saved.before : DEFAULT_PREFS.before,
      checkIn: typeof saved.checkIn === 'boolean' ? saved.checkIn : DEFAULT_PREFS.checkIn,
    };
  } catch {
    prefs = DEFAULT_PREFS;
  }
  listeners.forEach((fn) => fn());
}

export async function savePrefs(next: Prefs) {
  prefs = next;
  listeners.forEach((fn) => fn());
  await setMeta(KEY, JSON.stringify(next));
}
