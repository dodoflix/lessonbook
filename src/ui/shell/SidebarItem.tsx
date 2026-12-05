import type { ReactNode } from 'react';
import { NavLink } from 'react-router';

import { Icon, type IconName } from '../Icon';
import type { SectionKey } from '../sections';
import { Text } from '../Text';
import styles from './SidebarItem.module.css';

type Props = {
  label: string;
  /** Leading glyph. */
  icon?: IconName;
  /** A custom leading node (an avatar) instead of `icon`; wears a ring while the page is current. */
  leading?: ReactNode;
  /** Muted until hovered: utility actions (Lock, Install) next to the navigation. */
  quiet?: boolean;
  /** `warning` paints icon and label in the warning colour (something needs attention); hover is unchanged. */
  tone?: 'warning';
  /** The taller teacher entry: bold 16px name next to `leading`. */
  profile?: boolean;
  /** Give the entry that section's hue (`data-section`). */
  section?: SectionKey;
} & ({ to: string; end?: boolean; onClick?: never } | { onClick: () => void; to?: never; end?: never });

/**
 * One entry of the wide-layout sidebar: a link (`to`, marked current by the router) or an action (`onClick`).
 * Used for the navigation, the profile entry and every utility row (Lock, Install), so they all share one size, press and hover.
 */
export function SidebarItem({ label, icon, leading, quiet, tone, profile, section, to, end, onClick }: Props) {
  const body = (
    <>
      {leading ?? (icon ? <Icon name={icon} size={19} /> : null)}
      {profile ? (
        <Text variant="bodyStrong" as="span" lines={1}>
          {label}
        </Text>
      ) : (
        <span className={styles.label}>{label}</span>
      )}
    </>
  );
  const flags = { 'data-quiet': quiet ? '' : undefined, 'data-tone': tone, 'data-profile': profile ? '' : undefined, 'data-section': section };
  return to !== undefined ? (
    <NavLink to={to} end={end} className={styles.item} {...flags}>
      {body}
    </NavLink>
  ) : (
    <button type="button" className={styles.item} onClick={onClick} {...flags}>
      {body}
    </button>
  );
}
