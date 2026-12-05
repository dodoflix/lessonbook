/**
 * Motion helpers (CSS keyframes; honour prefers-reduced-motion: fade only). Durations and curves come from the `--dur-*` / `--ease*` tokens.
 */
import type { CSSProperties, ReactNode } from 'react';

import styles from './motion.module.css';

/** Eases its child in on mount: rise + fade with a capped stagger by `index`. */
export function Reveal({ index = 0, className, children }: { index?: number; className?: string; children: ReactNode }) {
  return (
    <div className={[styles.reveal, className].filter(Boolean).join(' ')} style={{ '--i': Math.min(index, 8) } as CSSProperties}>
      {children}
    </div>
  );
}

/** Enter by sliding `from` px horizontally (negative = from the left) while fading in. Re-key the element to replay. */
export function SlideIn({ from = 48, className, children }: { from?: number; className?: string; children: ReactNode }) {
  return (
    <div className={[styles.slide, className].filter(Boolean).join(' ')} style={{ '--from': `${from}px` } as CSSProperties}>
      {children}
    </div>
  );
}

/** Springy pop-in for hero elements. */
export function Pop({ delay = 0, className, children }: { delay?: number; className?: string; children: ReactNode }) {
  return (
    <div className={[styles.pop, className].filter(Boolean).join(' ')} style={{ '--delay': `${delay}ms` } as CSSProperties}>
      {children}
    </div>
  );
}
