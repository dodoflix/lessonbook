import type { IconName } from '../Icon';
import { Text } from '../Text';
import { IconTile } from './IconTile';
import styles from './OptionCard.module.css';

/** A choice that acts on tap (not a radio): icon tile, title, one line of explanation. `primary` marks the recommended one; `busy` shows a spinner and blocks taps. */
export function OptionCard({ icon, tone, title, body, onClick, busy, primary }: { icon: IconName; tone: number; title: string; body: string; onClick: () => void; busy?: boolean; primary?: boolean }) {
  return (
    <button type="button" className={primary ? `${styles.option} ${styles.primary}` : styles.option} disabled={busy} aria-busy={busy || undefined} onClick={onClick}>
      <IconTile icon={icon} tone={tone} busy={busy} />
      <span className={styles.text}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </span>
    </button>
  );
}
