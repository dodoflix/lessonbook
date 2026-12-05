import { Icon, type IconName } from './Icon';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'accent' | 'strong' | 'success' | 'warning' | 'danger';

/** Small status pill (state, count, label). `strong` is the filled accent for "live now"; the rest are soft washes. Not interactive: use `Chip` to choose. `title` is the hover hint. */
export function Badge({ label, tone = 'neutral', icon, title }: { label: string; tone?: BadgeTone; icon?: IconName; title?: string }) {
  return (
    <span className={styles.badge} data-tone={tone} title={title}>
      {icon ? <Icon name={icon} size={12} /> : null}
      {label}
    </span>
  );
}
