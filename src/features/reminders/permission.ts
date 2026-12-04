import { useEffect, useSyncExternalStore } from 'react';

import { backend } from './platform';
import type { Permission } from './types';

let current: Permission = { status: 'undetermined', canAskAgain: true };
const listeners = new Set<() => void>();

export const getPermission = () => current;

export async function refreshPermission(): Promise<Permission> {
  const next = await backend.permission();
  if (next.status !== current.status || next.canAskAgain !== current.canAskAgain) {
    current = next;
    listeners.forEach((fn) => fn());
  }
  return current;
}

export async function requestPermission(): Promise<Permission> {
  current = await backend.request();
  listeners.forEach((fn) => fn());
  return current;
}

/** Live OS permission; re-read whenever the tab becomes visible again (the user may have changed it in browser settings). */
export function usePermission(): Permission {
  useEffect(() => {
    void refreshPermission();
    const onVisible = () => document.visibilityState === 'visible' && void refreshPermission();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    getPermission,
  );
}
