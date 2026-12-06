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
  /** A state worth a glance (Drive needs reconnecting): a small dot on the icon. Say it in `label` too, the dot is not announced. */
  status?: 'warning';
  /** The sidebar carries the same entry on wide screens, so the header one disappears there. */
  hideOnWide?: boolean;
} & ({ to: string; onClick?: never } | { onClick: () => void; to?: never });

/** A round icon in a page header: a link (marked current by the router) or an action (`onClick`). */
export function HeaderLink({ label, icon, children, status, hideOnWide = true, to, onClick }: Props) {
  const glyph = children ?? (icon ? <Icon name={icon} size={20} /> : null);
  const flags = { 'data-hide-wide': hideOnWide ? '' : undefined };
  if (to !== undefined)
    return (
      <NavLink to={to} className={styles.link} aria-label={label} title={label} {...flags}>
        {glyph}
        {status ? <span className={styles.dot} data-status={status} aria-hidden /> : null}
      </NavLink>
    );
  return <span className={styles.action} {...flags}>{icon ? <IconButton icon={icon} label={label} onClick={onClick} /> : null}</span>;
}
