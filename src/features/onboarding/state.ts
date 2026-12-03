import { useSyncExternalStore } from 'react';

import { getMeta, setMeta } from '@/db/db';

/** First-launch gate. Device-local (meta), so each new device gets the welcome once. */
let onboarded = false;
const listeners = new Set<() => void>();

/** Read the saved flag once after openDb(). */
export async function restoreOnboarded() {
  onboarded = (await getMeta('onboarded')) === '1';
}

export function useOnboarded(): boolean {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => onboarded,
  );
}

/** Leave onboarding and enter the workspace. */
export async function finishOnboarding() {
  await setMeta('onboarded', '1');
  onboarded = true;
  listeners.forEach((fn) => fn());
}
