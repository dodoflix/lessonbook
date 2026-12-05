import { useId, type ReactNode } from 'react';
import { Link } from 'react-router';

import { Icon } from './Icon';
import styles from './ListRow.module.css';
import { Reveal } from './motion';
import { Text } from './Text';

/**
 * Row: leading element, title + subtitle, trailing element. Interactive when `onClick` (button), `to` (link) or `href` (external
 * link: new tab, ends in an external-link glyph) is given. `hint` is a screen-reader-only description of what pressing it does.
 * Pass `index` inside lists to ease rows in (staggered).
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onClick,
  to,
  href,
  selected,
  chevron,
  hint,
  index,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  /** Navigate here (renders a real link). */
  to?: string;
  /** Open this address in a new tab. */
  href?: string;
  selected?: boolean;
  chevron?: boolean;
  hint?: string;
  index?: number;
}) {
  const hintId = useId();
  const cls = [styles.row, (onClick || to || href) && styles.interactive, selected && styles.selected].filter(Boolean).join(' ');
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
      {chevron || href ? (
        <span className={styles.chev}>
          <Icon name={href ? 'external-link' : 'chevron-right'} size={href ? 16 : 18} />
        </span>
      ) : null}
    </>
  );
  const describedBy = hint ? hintId : undefined;
  const row = to ? (
    <Link to={to} className={cls} aria-current={selected ? 'true' : undefined} aria-describedby={describedBy}>
      {body}
    </Link>
  ) : href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className={cls} aria-describedby={describedBy}>
      {body}
    </a>
  ) : onClick ? (
    <button type="button" className={cls} onClick={onClick} aria-pressed={selected || undefined} aria-describedby={describedBy}>
      {body}
    </button>
  ) : (
    <div className={cls}>{body}</div>
  );
  const described = hint ? (
    <>
      {row}
      <span id={hintId} className="sr-only">
        {hint}
      </span>
    </>
  ) : (
    row
  );
  return index === undefined ? described : <Reveal index={index}>{described}</Reveal>;
}
