import type { CSSProperties } from 'react';

import { Avatar, type AvatarProps } from './Avatar';
import styles from './EditableAvatar.module.css';
import { Icon } from './Icon';

/** An avatar that is a button (`label` names it) and wears a small pencil badge: "tap to change". */
export function EditableAvatar({ label, onClick, size = 56, ...avatar }: AvatarProps & { label: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.button} style={{ '--size': `${size}px` } as CSSProperties} aria-label={label} onClick={onClick}>
      <Avatar size={size} {...avatar} />
      <span className={styles.edit} aria-hidden>
        <Icon name="edit-2" size={12} />
      </span>
    </button>
  );
}
