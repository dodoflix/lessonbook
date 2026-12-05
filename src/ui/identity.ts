import type { CSSProperties } from 'react';

export const IDENTITY_COUNT = 8;

/** Identity colour (`color` index 0..7 on students/groups) as CSS: spread into `style`; use `var(--id-bg)` for the wash and `var(--id-fg)` / `var(--id-text)` for dots and text (both >= 4.5:1 on the wash, the card and the page). */
export const identity = (index: number): CSSProperties => {
  const i = ((index % IDENTITY_COUNT) + IDENTITY_COUNT) % IDENTITY_COUNT;
  return { '--id-fg': `var(--id-${i}-fg)`, '--id-text': `var(--id-${i}-fg)`, '--id-bg': `var(--id-${i}-bg)` } as CSSProperties;
};
