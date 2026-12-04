import { useSyncExternalStore } from 'react';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
}

/** 'prompt' = the browser can show its install dialog (Chromium); 'ios' = only Share → Add to Home Screen; null = installed or unsupported. */
export type InstallKind = 'prompt' | 'ios' | null;

/** iPhone, iPad, and iPadOS posing as a Mac (desktop UA, but touch). */
export const isIos = (ua: string, platform: string, touchPoints: number) => /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1);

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

const standalone = () => matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const snapshot = (): InstallKind => (installed || standalone() ? null : deferred ? 'prompt' : isIos(navigator.userAgent, navigator.platform, navigator.maxTouchPoints) ? 'ios' : null);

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
