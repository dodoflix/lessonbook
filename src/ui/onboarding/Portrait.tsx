import type { ReactNode } from 'react';

import { Icon, type IconName } from '../Icon';
import styles from './Portrait.module.css';

/**
 * A character as a button (`label` is its accessible name) with a small icon badge, and two actions below it (Buttons: the first is tinted).
 * `nudge` (any number) plays a small spring each time it changes (the name's length: the character reacts while it is typed); `undefined` = never.
 */
export function Portrait({ label, onClick, nudge, badge = 'shuffle', actions, children }: { label: string; onClick: () => void; nudge?: number; badge?: IconName; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className={styles.who}>
      <button key={nudge ?? ''} type="button" className={nudge === undefined ? styles.portrait : `${styles.portrait} ${styles.nudge}`} aria-label={label} onClick={onClick}>
        {children}
        <span className={styles.badge} aria-hidden>
          <Icon name={badge} size={20} />
        </span>
      </button>
      {actions ? <div className={styles.pair}>{actions}</div> : null}
    </div>
  );
}
