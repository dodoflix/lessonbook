import { type CSSProperties, useId } from 'react';

import styles from './Segmented.module.css';

export interface SegmentedProps<T extends string> {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  'aria-label'?: string;
}

/** One-of choice: native radios under a sliding thumb (arrow keys work for free). */
export function Segmented<T extends string>({ value, options, onChange, ...aria }: SegmentedProps<T>) {
  const name = useId();
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div role="radiogroup" className={styles.segmented} style={{ '--n': options.length, '--i': index } as CSSProperties} {...aria}>
      <span className={styles.thumb} aria-hidden />
      {options.map((o) => (
        <label key={o.value} className={styles.segment}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} />
          {o.label}
        </label>
      ))}
    </div>
  );
}
