import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Icon } from './Icon';
import styles from './ListRow.module.css';
import { Reveal } from './motion';
import { Text } from './Text';

/**
 * Row: leading element, title + subtitle, trailing element. Interactive when `onClick` (button) or `to` (link) is given.
 * Pass `index` inside lists to ease rows in (staggered).
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onClick,
  to,
  selected,
  chevron,
  index,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  /** Navigate here (renders a real link). */
  to?: string;
  selected?: boolean;
  chevron?: boolean;
  index?: number;
}) {
  const cls = [styles.row, (onClick || to) && styles.interactive, selected && styles.selected].filter(Boolean).join(' ');
  const body = (
    <>
      {leading}
      <span className={styles.text}>
        <Text variant="bodyStrong" lines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" tone="muted" lines={1}>
            {subtitle}
          </Text>
        ) : null}
      </span>
      {trailing}
      {chevron ? (
        <span className={styles.chev}>
          <Icon name="chevron-right" size={18} />
        </span>
      ) : null}
    </>
  );
  const row = to ? (
    <Link to={to} className={cls} aria-current={selected ? 'true' : undefined}>
      {body}
    </Link>
  ) : onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-pressed={selected || undefined}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
  return index === undefined ? row : <Reveal index={index}>{row}</Reveal>;
}
