import { useSyncExternalStore } from 'react';

/** Breakpoints: phone < 768 <= wide (sidebar) ; split >= 1000 (list + detail side by side); desktop >= 1100. Keep in sync with the CSS media queries. */
export const BREAKPOINT = { wide: 768, split: 1000, desktop: 1100 } as const;
export const MAX_READABLE = 720;

// The sidebar also needs height: a landscape phone (863x360) keeps the phone layout. Same query as Shell.module.css.
const queries = [`(min-width: ${BREAKPOINT.wide}px) and (min-height: 480px)`, `(min-width: ${BREAKPOINT.split}px)`, `(min-width: ${BREAKPOINT.desktop}px)`];

function subscribe(fn: () => void) {
  const mqs = queries.map((q) => matchMedia(q));
  mqs.forEach((m) => m.addEventListener('change', fn));
  return () => mqs.forEach((m) => m.removeEventListener('change', fn));
}

const snapshot = () => queries.reduce((bits, q, i) => bits | (matchMedia(q).matches ? 1 << i : 0), 0);

/** Viewport class for layout decisions that CSS alone cannot express. Prefer media queries in CSS. */
export function useLayout() {
  const bits = useSyncExternalStore(subscribe, snapshot, () => 0);
  return { wide: !!(bits & 1), split: !!(bits & 2), desktop: !!(bits & 4) };
}

/** Pointer devices only: touch screens leave :hover stuck after a tap. */
export const canHover = () => matchMedia('(hover: hover)').matches;

/** Touch-first device: focusing a text field opens the on-screen keyboard, so never do it unprompted. iPadOS Safari may present a Mac user agent; it is the Mac with a touch screen. */
export const isCoarse = () => matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
