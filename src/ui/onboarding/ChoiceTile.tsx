import { Icon, type IconName } from '../Icon';
import { Text } from '../Text';
import styles from './ChoiceTile.module.css';
import { IconTile } from './IconTile';

/**
 * One radio tile of a group (`name` ties them together; put them in a `Grid role="radiogroup"`). With `icon` + `tone` it is a
 * decision card: icon, one-word `title`, tiny `hint`. `compact` drops the icon and shrinks the tile (a language: big code, name below).
 */
export function ChoiceTile({ name, value, checked, onSelect, title, hint, icon, tone = 0, compact }: { name: string; value: string; checked: boolean; onSelect: () => void; title: string; hint?: string; icon?: IconName; tone?: number; compact?: boolean }) {
  return (
    <label className={compact ? `${styles.choice} ${styles.compact}` : styles.choice}>
      <input type="radio" name={name} value={value} checked={checked} onChange={onSelect} />
      {icon ? (
        <span className={styles.icon}>
          <IconTile icon={icon} tone={tone} />
        </span>
      ) : null}
      <Text variant={compact ? 'title' : 'bodyStrong'} tone={compact ? 'inherit' : undefined}>
        {title}
      </Text>
      {hint ? (
        <Text variant={compact ? 'label' : 'small'} tone="muted">
          {hint}
        </Text>
      ) : null}
      <span className={styles.tick} aria-hidden>
        <Icon name="check" size={14} />
      </span>
    </label>
  );
}
