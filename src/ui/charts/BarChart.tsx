import type { CSSProperties } from 'react';

import { Text } from '../Text';
import styles from './BarChart.module.css';

export interface Bar {
  key: string;
  label: string;
  /** Any non-negative number; bars are scaled to the largest. Zero draws the dotted "empty" outline. */
  value: number;
  /** Accessible description of the bar ("Week 1: $120"); the label under it is then hidden from assistive tech. */
  description: string;
}

/**
 * Column chart: one bar per entry with its label under it. `grow` eases the bars up from zero on mount and `stagger` offsets them left to right
 * (re-key the chart to replay it); `gap` is the space between bars. Both motions stop under reduced motion.
 */
export function BarChart({ bars, height = 88, grow = true, stagger = true, gap = 'sm' }: { bars: Bar[]; height?: number; grow?: boolean; stagger?: boolean; gap?: 'sm' | 'md' }) {
  const top = Math.max(1, ...bars.map((b) => b.value));
  return (
    <div className={styles.bars} data-gap={gap} style={{ '--height': `${height}px` } as CSSProperties}>
      {bars.map((b, i) => (
        <div key={b.key} className={styles.bar} role="img" aria-label={b.description}>
          <div className={styles.area}>
            <div className={styles.fill} data-empty={b.value ? undefined : ''} data-grow={grow ? '' : undefined} style={{ '--bar': (b.value / top) * 100, '--i': stagger ? i : 0 } as CSSProperties} />
          </div>
          <div className={styles.label}>
            <Text as="div" variant="caption" tone="muted">
              {b.label}
            </Text>
          </div>
        </div>
      ))}
    </div>
  );
}
