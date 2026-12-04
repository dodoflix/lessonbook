import type { CSSProperties, ReactNode } from 'react';

import styles from './RainbowRing.module.css';

/** Brand moment: a slowly rotating multicolour ring around a solid fill. Used for the "Log lesson" button only. Reduced motion → static. */
export function RainbowRing({ width, height = width, radius, thickness = 3, fill = 'var(--text)', children }: { width: number | string; height?: number | string; radius: number; thickness?: number; fill?: string; children?: ReactNode }) {
  return (
    <span className={styles.ring} style={{ width, height, borderRadius: radius, '--thickness': `${thickness}px`, '--fill': fill } as CSSProperties}>
      <span className={styles.fill} style={{ borderRadius: Math.max(0, radius - thickness) }}>
        {children}
      </span>
    </span>
  );
}
