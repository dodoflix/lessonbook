import type { ReactNode } from 'react';

import { IconButton } from './Button';
import { Icon, type IconName } from './Icon';
import type { SectionKey } from './sections';
import { Text } from './Text';
import styles from './ToastCard.module.css';

/**
 * The card inside a `Toast`: optional icon, `title`, optional `body`, optional close button, and `actions` (buttons).
 * `actionsInline` puts the actions at the end of the title row (a one-line toast) instead of on their own row under the text.
 * `tone="accent"` outlines it in the accent colour (something needs attention); `enter` plays the slide-in (turn off for a toast that is already on screen).
 */
export function ToastCard({
  icon,
  tone = 'plain',
  title,
  body,
  actions,
  actionsInline,
  close,
  enter = true,
  section,
  role = 'alert',
}: {
  icon?: IconName;
  tone?: 'plain' | 'accent';
  title: string;
  body?: string;
  actions?: ReactNode;
  actionsInline?: boolean;
  /** Close button; its `label` is the accessible name. */
  close?: { label: string; onClick: () => void };
  enter?: boolean;
  /** Give the card that section's hue. */
  section?: SectionKey;
  role?: 'alert' | 'status';
}) {
  const inline = actionsInline && !!actions;
  return (
    <div className={styles.card} role={role} data-tone={tone} data-inline={inline ? '' : undefined} data-enter={enter ? '' : undefined} data-section={section}>
      <div className={styles.head}>
        {icon ? <Icon name={icon} size={20} /> : null}
        <div className={styles.text}>
          <Text variant="bodyStrong">{title}</Text>
          {body ? (
            <Text variant="small" tone="muted">
              {body}
            </Text>
          ) : null}
        </div>
        {inline ? actions : null}
        {close ? <IconButton icon="x" label={close.label} onClick={close.onClick} /> : null}
      </div>
      {actions && !inline ? <div className={styles.actions}>{actions}</div> : null}
    </div>
  );
}
