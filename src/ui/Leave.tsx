import type { ReactNode } from 'react';

import styles from './Leave.module.css';

/**
 * Wraps a list row that is about to drop out of the list. While `leaving` the row (which should now show its check) stays a
 * moment, then collapses to nothing. Not leaving, it adds no visual box. Honours reduced motion (the delay stays, the collapse is instant).
 */
export function Leave({ leaving, children }: { leaving: boolean; children: ReactNode }) {
  return (
    <div className={styles.leave} data-leaving={leaving ? '' : undefined}>
      <div className={styles.inner}>{children}</div>
    </div>
  );
}
