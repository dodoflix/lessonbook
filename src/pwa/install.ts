import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

/**
 * 'prompt' = the browser can show its install dialog (Chromium); 'ios' = only Share → Add to Home Screen;
 * 'safari-mac' = only File → Add to Dock; null = installed or no way to install (Firefox, older Safari).
 */
export type InstallKind = 'prompt' | 'ios' | 'safari-mac' | null;

/** iPhone, iPad, and iPadOS posing as a Mac (desktop UA, but touch). */
export const isIos = (ua: string, platform: string, touchPoints: number) => /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1);

/** Safari 17+ on a Mac can add web apps to the Dock; Chromium and Firefox UAs also mention Safari or Version/, so they are excluded. */
export const isMacSafari = (ua: string, platform: string, touchPoints: number) =>
  platform === 'MacIntel' && touchPoints === 0 && !/Chrome|Chromium|Edg|OPR|Firefox|FxiOS/.test(ua) && Number(/Version\/(\d+)/.exec(ua)?.[1]) >= 17;

const SNOOZE_MS = 14 * 864e5;
export const snoozeUntil = (now: number) => now + SNOOZE_MS;

/** The Today hint waits for a good moment (a logged lesson or a second visit, never first paint) and stays away while snoozed. */
export const hintDue = (s: { kind: InstallKind; lessons: number; visits: number; snoozedUntil: number; now: number }) =>
  s.kind !== null && s.now >= s.snoozedUntil && (s.lessons > 0 || s.visits >= 2);

const VISITS = 'install_visits';
const SNOOZED = 'install_hint_until';
export const readSnooze = () => Number(localStorage.getItem(SNOOZED)) || 0;
export const writeSnooze = (until: number) => localStorage.setItem(SNOOZED, String(until));
/** Visits = browser sessions that opened the app, counted once per tab session. */
export const readVisits = () => Number(localStorage.getItem(VISITS)) || 0;
/** Forget the install-hint counters (part of "Erase this device"; localStorage is shared with other apps on the same origin, so only these keys go). */
export function clearInstallPrefs() {
  localStorage.removeItem(SNOOZED);
  localStorage.removeItem(VISITS);
  sessionStorage.removeItem(VISITS);
}
if (!sessionStorage.getItem(VISITS)) {
  sessionStorage.setItem(VISITS, '1');
  localStorage.setItem(VISITS, String(readVisits() + 1));
}

let deferred: InstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  deferred = e as InstallPromptEvent;
  emit();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  deferred = null;
  emit();
});

export const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const snapshot = (): InstallKind => {
  if (installed || standalone()) return null;
  const { userAgent: ua, platform, maxTouchPoints: touch } = navigator;
  return deferred ? 'prompt' : isIos(ua, platform, touch) ? 'ios' : isMacSafari(ua, platform, touch) ? 'safari-mac' : null;
};

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

/** How this browser can install the app right now (null once installed: hide the affordance). */
export const useInstallKind = () => useSyncExternalStore(subscribe, snapshot, () => null);

/** Show the browser's install dialog; the event is single-use. */
export async function install() {
  const e = deferred;
  if (!e) return;
  deferred = null;
  emit();
  await e.prompt();
}
