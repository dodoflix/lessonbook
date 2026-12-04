import { useSyncExternalStore } from 'react';

/** Registers the service worker (production web build only) and tracks a newer one waiting to take over. */
let waiting: ServiceWorker | null = null;
const listeners = new Set<() => void>();
const setWaiting = (w: ServiceWorker | null) => {
  waiting = w;
  listeners.forEach((l) => l());
};

// Base path from experiments.baseUrl ("/lessonbook" on GitHub Pages), inlined at build time; the SW scope must match it.
const base = `${(process.env.EXPO_BASE_URL ?? '').replace(/\/+$/, '')}/`;

if (process.env.NODE_ENV === 'production' && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
  // Async routes load this module after the window's load event has usually fired already.
  const register = () =>
    navigator.serviceWorker.register(`${base}sw.js`, { scope: base }).then((reg) => {
      // A waiting worker only counts as an update when an older one already controls this page (not on first install).
      const track = () => reg.waiting && navigator.serviceWorker.controller && setWaiting(reg.waiting);
      track();
      reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', track));
      // Installed apps stay open for days: look for a new deploy whenever the app comes back to the foreground.
      document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void reg.update());
    }, () => {});
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export const useUpdateReady = () => useSyncExternalStore(subscribe, () => waiting !== null, () => false);

/** Activate the waiting worker and reload once it controls the page. */
export function reloadForUpdate() {
  navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true });
  waiting?.postMessage('skip-waiting');
}
