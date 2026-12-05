import type { ReactNode } from 'react';

import { IconButton } from '../Button';
import { Text } from '../Text';
import styles from './PersonPill.module.css';

/** A list item for something just added: avatar, name and a remove button (`removeLabel` is its accessible name). Pops in; put several in a `Row as="ul" wrap`. */
export function PersonPill({ avatar, name, removeLabel, onRemove }: { avatar: ReactNode; name: string; removeLabel: string; onRemove: () => void }) {
  return (
    <li className={styles.pill}>
      {avatar}
      <span className={styles.name}>
        <Text variant="label" lines={1}>
          {name}
        </Text>
      </span>
      <IconButton icon="x" size={16} label={removeLabel} onClick={onRemove} />
    </li>
  );
}
