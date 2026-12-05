import type { CSSProperties, ReactNode } from 'react';

import { HeaderGlow } from './Screen';
import styles from './Split.module.css';

/**
 * Master/detail: a fixed-width list pane next to a flexible detail pane. Fills its parent (a `Screen scroll={false}`),
 * and each pane scrolls on its own, so neither the page nor the sidebar ever scrolls. Render it only where both fit
 * (`useLayout().split`); on a phone show one pane at a time.
 * `detail` is a page that scrolls itself (a `Screen`), or any content to be clipped to the pane.
 */
export function Split({ master, children, masterWidth = 340, masterLabel, glow }: { master: ReactNode; children: ReactNode; masterWidth?: number; /** Accessible name of the list pane. */ masterLabel?: string; /** The section-coloured glow behind the list pane's header (as on a `Screen`); the pane's content is layered above it. */ glow?: boolean }) {
  return (
    <div className={styles.split} style={{ '--master': `${masterWidth}px` } as CSSProperties}>
      <aside className={styles.master} aria-label={masterLabel}>
        {glow ? <HeaderGlow /> : null}
        <div className={styles.masterBody}>{master}</div>
      </aside>
      <div className={styles.detail}>{children}</div>
    </div>
  );
}
