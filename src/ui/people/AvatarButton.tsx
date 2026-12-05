import type { ReactNode } from 'react';

import styles from './AvatarButton.module.css';

/** An avatar that can be pressed (open the editor); `expanded` for one that reveals something. `label` names the action. */
export function AvatarButton({ label, onClick, expanded, children }: { label: string; onClick: () => void; expanded?: boolean; children: ReactNode }) {
  return (
    <button type="button" className={styles.button} aria-label={label} aria-expanded={expanded} onClick={onClick}>
      {children}
    </button>
  );
}
