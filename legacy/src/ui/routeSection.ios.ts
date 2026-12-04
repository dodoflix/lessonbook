import { useRouteNode } from 'expo-router/build/Route';

import type { SectionKey } from './theme';

const BY_TAB: Record<string, SectionKey> = { index: 'today', calendar: 'calendar', students: 'students', money: 'money', settings: 'settings' };

/**
 * iOS native tabs mount the route files directly, with no JS wrapper to provide a section. A screen's own
 * route file tells which tab it lives in (`./(tabs)/students/[id].tsx` → students); other routes → null.
 */
export function useRouteSection(): SectionKey | null {
  const tab = /^\.\/\(tabs\)\/([^/.]+)/.exec(useRouteNode()?.contextKey ?? '')?.[1];
  return (tab && BY_TAB[tab]) || null;
}
