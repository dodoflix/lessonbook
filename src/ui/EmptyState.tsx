import type { ReactNode } from 'react';

import styles from './EmptyState.module.css';
import { Icon, type IconName } from './Icon';
import type { SectionKey } from './sections';
import { Text } from './Text';

/** Friendly empty state that names the next action; the icon sits in a playful section-coloured blob. */
export function EmptyState({ icon, title, body, action, tint }: { icon: IconName; title: string; body?: string; action?: ReactNode; tint?: SectionKey }) {
  return (
    <div className={styles.empty} data-section={tint}>
      <div className={styles.art} aria-hidden>
        <div className={styles.blob}>
          <Icon name={icon} size={38} />
        </div>
        <span className={`${styles.dot} ${styles.d1}`} />
        <span className={`${styles.dot} ${styles.d2}`} />
        <span className={`${styles.dot} ${styles.d3}`} />
      </div>
      <Text variant="heading" center>
        {title}
      </Text>
      {body ? (
        <div className={styles.body}>
          <Text tone="muted" center>
            {body}
          </Text>
        </div>
      ) : null}
      {action ? <div className={styles.action}>{action}</div> : null}
    </div>
  );
}
