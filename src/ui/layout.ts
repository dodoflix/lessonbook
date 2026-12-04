import { useSyncExternalStore } from 'react';

/** Breakpoints: phone < 768 <= wide (sidebar) ; split >= 1000 (list + detail side by side); desktop >= 1100. Keep in sync with the CSS media queries. */
export const BREAKPOINT = { wide: 768, split: 1000, desktop: 1100 } as const;
export const MAX_READABLE = 720;

const query = (px: number) => `(min-width: ${px}px)`;

function subscribe(fn: () => void) {
  const mqs = Object.values(BREAKPOINT).map((px) => matchMedia(query(px)));
  mqs.forEach((m) => m.addEventListener('change', fn));
  return () => mqs.forEach((m) => m.removeEventListener('change', fn));
}

const snapshot = () => (matchMedia(query(768)).matches ? 1 : 0) | (matchMedia(query(1000)).matches ? 2 : 0) | (matchMedia(query(1100)).matches ? 4 : 0);

/** Viewport class for layout decisions that CSS alone cannot express. Prefer media queries in CSS. */
export function useLayout() {
  const bits = useSyncExternalStore(subscribe, snapshot, () => 0);
  return { wide: !!(bits & 1), split: !!(bits & 2), desktop: !!(bits & 4) };
}

/** Pointer devices only: touch screens leave :hover stuck after a tap. */
export const canHover = () => matchMedia('(hover: hover)').matches;
