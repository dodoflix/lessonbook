import { type ReactNode, useId } from 'react';

import { Button } from '../Button';
import { Icon, type IconName } from '../Icon';
import { Text, type Tone } from '../Text';
import styles from './AgendaRow.module.css';

const GLYPH: Record<'done' | 'warning' | 'cancelled', { icon: IconName; size: number }> = {
  done: { icon: 'check-circle', size: 24 },
  warning: { icon: 'user-x', size: 22 },
  cancelled: { icon: 'x-circle', size: 22 },
};

/**
 * One session (or unscheduled lesson) in a day's agenda: a press target with `leading` (an avatar), `title`, `meta` and an optional
 * `detail` line, then at the end either a one-tap `action` (Complete) or a state `glyph`. `hint` is the screen-reader description of
 * what tapping the row does. `cancelled` dims the row and strikes the title.
 */
export function AgendaRow({
  title,
  meta,
  detail,
  detailTone = 'muted',
  leading,
  hint,
  onOpen,
  cancelled,
  glyph,
  action,
}: {
  title: string;
  meta: string;
  detail?: string;
  detailTone?: Tone;
  leading: ReactNode;
  hint: string;
  onOpen: () => void;
  cancelled?: boolean;
  glyph?: keyof typeof GLYPH;
  action?: { label: string; onClick: () => void };
}) {
  const hintId = useId();
  const g = glyph && GLYPH[glyph];
  return (
    <div className={styles.row}>
      <button type="button" className={styles.main} data-cancelled={cancelled ? '' : undefined} aria-describedby={hintId} onClick={onOpen}>
        {leading}
        <span className={styles.text}>
          <Text variant="bodyStrong" lines={1} strike={cancelled}>
            {title}
          </Text>
          <Text variant="small" tone="muted" tabular lines={1}>
            {meta}
          </Text>
          {detail ? (
            <Text variant="small" tone={detailTone} lines={1}>
              {detail}
            </Text>
          ) : null}
        </span>
      </button>
      <span id={hintId} className="sr-only">
        {hint}
      </span>
      {action ? (
        <Button kind="primary" label={action.label} onClick={action.onClick} />
      ) : g ? (
        <span className={styles.glyph} data-glyph={glyph}>
          <Icon name={g.icon} size={g.size} />
        </span>
      ) : null}
    </div>
  );
}
