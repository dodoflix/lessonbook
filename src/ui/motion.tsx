/**
 * Motion helpers (CSS keyframes; honour prefers-reduced-motion: fade only). Durations and curves come from the `--dur-*` / `--ease*` tokens.
 */
import type { CSSProperties, ReactNode } from 'react';

import styles from './motion.module.css';

/** Eases its child in on mount: rise + fade with a capped stagger by `index`. */
export function Reveal({ index = 0, children }: { index?: number; children: ReactNode }) {
  return (
    <div className={styles.reveal} style={{ '--i': Math.min(index, 8) } as CSSProperties}>
      {children}
    </div>
  );
}

/** Enter by sliding `from` px horizontally (negative = from the left) while fading in. Re-key the element to replay. */
export function SlideIn({ from = 48, children }: { from?: number; children: ReactNode }) {
  return (
    <div className={styles.slide} style={{ '--from': `${from}px` } as CSSProperties}>
      {children}
    </div>
  );
}

/** Springy pop-in for hero elements. */
export function Pop({ delay = 0, children }: { delay?: number; children: ReactNode }) {
  return (
    <div className={styles.pop} style={{ '--delay': `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
