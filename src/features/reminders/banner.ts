import { useSyncExternalStore } from 'react';

import type { NotifData } from './types';

export interface Banner {
  id: string;
  title: string;
  body: string;
  data: NotifData;
}

let banners: Banner[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

/** In-app reminders for platforms/permissions where the OS cannot show a notification (web). */
export function showBanner(b: Banner) {
  banners = [...banners.filter((x) => x.id !== b.id), b];
  emit();
}

export function dismissBanner(id: string) {
  banners = banners.filter((b) => b.id !== id);
  emit();
}

export function useBanners(): Banner[] {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => banners,
  );
}
