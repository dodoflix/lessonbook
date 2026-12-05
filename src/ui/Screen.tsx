import { type ReactNode, useEffect, useRef } from 'react';

import styles from './Screen.module.css';
import { Text } from './Text';
import type { SectionKey } from './sections';

/** Soft section-coloured glow behind a page header: a playful colour cue that stays out of the way. Uses the surrounding `data-section` unless `section` is given. */
export function HeaderGlow({ section }: { section?: SectionKey }) {
  return <div className={styles.glow} data-section={section} aria-hidden />;
}

/**
 * Page scaffold: scrolls, centres content to a readable width, pads for the phone tab bar.
 * `title` renders the display heading (h1) with an optional `subtitle` line under it; `leading` sits before it (back button),
 * `actions` at its right; `section` sets that section's colours; `width` picks reading (720) or dashboard (1080) content width.
 * `scroll={false}` = fixed-height container for pages that manage their own scrolling (split views).
 */
export function Screen({
  title,
  subtitle,
  actions,
  children,
  scroll = true,
  padded = true,
  section,
  width,
  leading,
}: {
  title?: string;
  /** A line (or badge row) under the title, in the accent colour. */
  subtitle?: ReactNode;
  leading?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  section?: SectionKey;
  /** Content width: `reading` (default, 720) for forms and lists, `dashboard` (1080) for overviews. */
  width?: 'reading' | 'dashboard';
}) {
  const ref = useRef<HTMLElement>(null);
  // Focus the scroller on mount so PageDown/Space/arrows scroll it right after navigating, unless focus is already inside.
  useEffect(() => {
    const el = ref.current;
    if (el && !el.contains(document.activeElement)) el.focus({ preventScroll: true });
  }, []);
  return (
    <main ref={ref} tabIndex={-1} className={[styles.screen, !scroll && styles.fixed].filter(Boolean).join(' ')} data-section={section}>
      {section ? <HeaderGlow /> : null}
      <div className={[styles.page, padded && styles.padded, width === 'dashboard' && styles.dashboard].filter(Boolean).join(' ')}>
        {title ? (
          <header className={styles.header}>
            {leading ? <div className={styles.leading}>{leading}</div> : null}
            <div className={styles.titles}>
              <Text as="h1" variant="title" className={styles.title}>
                {title}
              </Text>
              {subtitle ? (
                <Text as="div" variant="small" className={styles.subtitle}>
                  {subtitle}
                </Text>
              ) : null}
            </div>
            {actions ? <div className={styles.actions}>{actions}</div> : null}
          </header>
        ) : null}
        {children}
      </div>
    </main>
  );
}
