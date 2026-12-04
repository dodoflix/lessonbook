import type { CSSProperties, ReactNode } from 'react';

import styles from './Screen.module.css';
import { Text } from './Text';
import type { SectionKey } from './sections';

/** Soft section-coloured glow behind a page header: a playful colour cue that stays out of the way. Uses the surrounding `data-section` unless `section` is given. */
export function HeaderGlow({ section }: { section?: SectionKey }) {
  return <div className={styles.glow} data-section={section} aria-hidden />;
}

/**
 * Page scaffold: scrolls, centres content to a readable width, pads for the phone tab bar.
 * `title` renders the display heading (h1); `actions` sit at its right; `section` sets that section's colours.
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
  maxWidth,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  section?: SectionKey;
  /** Content width cap in px (default: readable column); wider for dashboards. */
  maxWidth?: number;
}) {
  return (
    <main className={[styles.screen, !scroll && styles.fixed].filter(Boolean).join(' ')} data-section={section} style={maxWidth ? ({ '--page-max': `${maxWidth}px` } as CSSProperties) : undefined}>
      {section ? <HeaderGlow /> : null}
      <div className={[styles.page, padded && styles.padded].filter(Boolean).join(' ')}>
        {title ? (
          <header className={styles.header}>
            <div className={styles.titles}>
              <Text as="h1" variant="title" className={styles.title}>
                {title}
              </Text>
              {subtitle ? (
                <Text variant="small" className={styles.subtitle}>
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
