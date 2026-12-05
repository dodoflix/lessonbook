import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

import { IconButton } from '../Button';
import { Icon, type IconName } from '../Icon';
import styles from './HeaderLink.module.css';

type Props = {
  /** Accessible name and tooltip (there is no visible text). */
  label: string;
  icon?: IconName;
  /** A custom glyph (an avatar) instead of `icon`. */
  children?: ReactNode;
  /** The sidebar carries the same entry on wide screens, so the header one disappears there. */
  hideOnWide?: boolean;
} & ({ to: string; onClick?: never } | { onClick: () => void; to?: never });

/** A round icon in a page header: a link (marked current by the router) or an action (`onClick`). */
export function HeaderLink({ label, icon, children, hideOnWide = true, to, onClick }: Props) {
  const glyph = children ?? (icon ? <Icon name={icon} size={20} /> : null);
  const flags = { 'data-hide-wide': hideOnWide ? '' : undefined };
  if (to !== undefined)
    return (
      <NavLink to={to} className={styles.link} aria-label={label} title={label} {...flags}>
        {glyph}
      </NavLink>
    );
  return <span className={styles.action} {...flags}>{icon ? <IconButton icon={icon} label={label} onClick={onClick} /> : null}</span>;
}
