import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { Icon } from '../Icon';
import { RainbowRing } from '../RainbowRing';
import { IconBadge } from '../Section';
import { Text } from '../Text';
import { SidebarItem } from './SidebarItem';
import styles from './Sidebar.module.css';
import type { LogAction, NavItem } from './types';

/**
 * The wide-layout sidebar: brand, the Log lesson call to action (with its keyboard hint), the navigation, then a spring and
 * the `footer` entries (Lock, Install, sync status) and the `profile` entry. Hidden by AppShell on phones.
 */
export function Sidebar({ appName, items, log, hint, shortcut, footer, profile }: { appName: string; items: NavItem[]; log: LogAction; hint: string; shortcut: string; footer?: ReactNode; profile?: ReactNode }) {
  return (
    <aside className={styles.side} aria-label={appName}>
      <div className={styles.brand}>
        <IconBadge icon="book-open" size={36} />
        <Text variant="title" as="span">
          {appName}
        </Text>
      </div>
      <Link to={log.to} onClick={(e) => { e.preventDefault(); log.onOpen(); }} className={styles.logo} title={hint} aria-keyshortcuts={shortcut}>
        <RainbowRing width="100%" height={52} radius={26} thickness={3} ink="var(--log-ink)">
          <span className={styles.logoBody}>
            <Icon name="plus" size={18} />
            <Text variant="bodyStrong" tone="inherit" as="span">
              {log.label}
            </Text>
            <span className={styles.kbd} aria-hidden>
              {shortcut}
            </span>
          </span>
        </RainbowRing>
      </Link>
      <div className={styles.gap} />
      {items.map((item) => (
        <SidebarItem key={item.to} to={item.to} end={item.to === '/'} icon={item.icon} label={item.label} section={item.section} />
      ))}
      <div className={styles.spring} />
      {footer}
      {profile}
    </aside>
  );
}
