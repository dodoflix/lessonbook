import { Link, NavLink } from 'react-router';

import { Icon } from '../Icon';
import { RainbowRing } from '../RainbowRing';
import { Text } from '../Text';
import styles from './NavBar.module.css';
import type { LogAction, NavItem } from './types';

/**
 * The phone tab bar: the items split around a raised "Log lesson" button in the thumb zone. The button is always mounted
 * (the bar is only hidden by CSS on wide screens), so it never remounts while the page changes.
 */
export function NavBar({ items, label, log }: { items: NavItem[]; label: string; log: LogAction }) {
  const half = Math.floor(items.length / 2);
  const entry = (item: NavItem) => (
    <NavLink key={item.to} to={item.to} end={item.to === '/'} className={styles.item} data-section={item.section}>
      <span className={styles.pillWrap}>
        <span className={styles.pill} />
        <Icon name={item.icon} size={22} />
      </span>
      <Text variant="caption" tone="inherit">
        {item.label}
      </Text>
    </NavLink>
  );
  return (
    <nav className={styles.bar} aria-label={label}>
      {items.slice(0, half).map(entry)}
      <div className={styles.fabSlot}>
        <Link to={log.to} onClick={(e) => { e.preventDefault(); log.onOpen(); }} className={styles.fab} aria-label={log.label}>
          <RainbowRing width={64} radius={32} thickness={4} ink="var(--log-ink)">
            <Icon name="plus" size={28} />
          </RainbowRing>
        </Link>
      </div>
      {items.slice(half).map(entry)}
    </nav>
  );
}
