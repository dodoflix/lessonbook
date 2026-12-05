import { type CSSProperties, useId } from 'react';

import styles from './Segmented.module.css';

export interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  /** A toolbar-sized control (220px, shrinks if the row is short) instead of filling its column. */
  compact?: boolean;
  'aria-label'?: string;
}

/** One-of choice: native radios under a sliding thumb (arrow keys work for free). Long labels truncate with an ellipsis. */
export function Segmented<T extends string>({ value, options, onChange, disabled, compact, ...aria }: SegmentedProps<T>) {
  const name = useId();
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" aria-disabled={disabled || undefined} className={styles.segmented} data-compact={compact ? '' : undefined} style={{ '--n': options.length, '--i': index } as CSSProperties} {...aria}>
      <span className={styles.thumb} aria-hidden />
      {options.map((o) => (
        <label key={o.value} className={styles.segment}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} disabled={disabled} onChange={() => onChange(o.value)} />
          <span className={styles.text}>{o.label}</span>
        </label>
      ))}
    </div>
  );
}
