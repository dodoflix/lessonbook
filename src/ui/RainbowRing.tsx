import type { CSSProperties, ReactNode } from 'react';

import styles from './RainbowRing.module.css';

/**
 * Brand moment: a multicolour ring around a solid fill (the "Log lesson" button). It turns only while hovered or focused,
 * or for a short `celebrate` pulse; at rest it is still. `ink` is the colour of the content on `fill` (must contrast with it).
 */
export function RainbowRing({ width, height = width, radius, thickness = 3, fill = 'var(--text)', ink = 'var(--bg)', celebrate, children }: { width: number | string; height?: number | string; radius: number; thickness?: number; fill?: string; ink?: string; celebrate?: boolean; children?: ReactNode }) {
  return (
    <span className={styles.ring} data-celebrate={celebrate || undefined} style={{ width, height, borderRadius: radius, '--thickness': `${thickness}px`, '--fill': fill, '--ink': ink } as CSSProperties}>
      <span className={styles.fill} style={{ borderRadius: Math.max(0, radius - thickness) }}>
        {children}
      </span>
    </span>
  );
}
