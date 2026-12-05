import type { ReactNode } from 'react';

import { Icon, type IconName } from './Icon';
import styles from './Notice.module.css';
import { Fill } from './Stack';
import { Text, type Tone } from './Text';

/**
 * An inline message: optional icon, text, optional action at the end. `tone` is the state (`warning` default). With `plain`
 * it has no wash or padding (a quiet note under a field); otherwise it is a tinted bar. Use `role="alert"` for errors that appear.
 */
export function Notice({ children, tone = 'warning', icon, action, plain, role }: { children: ReactNode; tone?: Extract<Tone, 'muted' | 'accent' | 'danger' | 'success' | 'warning'>; icon?: IconName; action?: ReactNode; plain?: boolean; role?: 'status' | 'alert' }) {
  return (
    <div className={styles.notice} data-tone={tone} data-plain={plain ? '' : undefined} role={role}>
      {icon ? <Icon name={icon} size={18} /> : null}
      <Fill>
        <Text as="div" variant="small" tone={tone}>
          {children}
        </Text>
      </Fill>
      {action}
    </div>
  );
}
