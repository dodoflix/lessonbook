import type { ReactNode } from 'react';

import { Icon } from './Icon';
import styles from './CheckRow.module.css';
import { Text } from './Text';

/**
 * A tickable line (syllabus topic): one press target with a square that checks, the title and an optional `detail`
 * under it (when it was covered). `trailing` holds extra actions (reorder, remove) at the end.
 */
export function CheckRow({ title, checked, onChange, detail, trailing }: { title: string; checked: boolean; onChange: () => void; detail?: string; trailing?: ReactNode }) {
  return (
    <div className={styles.row}>
      <button type="button" className={styles.tick} aria-pressed={checked} onClick={onChange}>
        <span className={styles.box}>
          <Icon name={checked ? 'check-square' : 'square'} size={22} />
        </span>
        <span className={styles.text}>
          <span className={styles.title}>{title}</span>
          {detail ? (
            <Text variant="caption" tone="muted">
              {detail}
            </Text>
          ) : null}
        </span>
      </button>
      {trailing}
    </div>
  );
}
