import { type ReactNode, useState } from 'react';

import type { SectionKey } from '../sections';
import { Text } from '../Text';
import styles from './AppShell.module.css';
import { NavBar } from './NavBar';
import { Sidebar } from './Sidebar';
import type { LogAction, NavItem } from './types';

/**
 * The responsive frame of the workspace. Phones (and landscape phones): bottom tab bar with the raised Log lesson button.
 * >= 768px wide and >= 480px tall: left sidebar (brand, Log button with its `shortcut` hint, navigation, `footer`, `profile`).
 * `section` sets the section hue (`data-section`) for every screen and sheet; `banner` is a persistent warning line above the page;
 * `fade` crossfades the page when the section changes (turn off for no motion).
 */
export function AppShell({
  section,
  items,
  appName,
  log,
  hint,
  shortcut,
  banner,
  footer,
  profile,
  fade = true,
  children,
}: {
  section: SectionKey | null;
  items: NavItem[];
  appName: string;
  log: LogAction;
  /** Tooltip of the sidebar Log button. */
  hint: string;
  /** The key that opens the logger; shown on the sidebar button. */
  shortcut: string;
  banner?: string;
  footer?: ReactNode;
  profile?: ReactNode;
  fade?: boolean;
  children: ReactNode;
}) {
  // Flipping between two identical keyframes restarts the animation without remounting the page.
  const [seen, setSeen] = useState(section);
  const [swaps, setSwaps] = useState(0);
  if (section !== seen) {
    setSeen(section);
    setSwaps(swaps + 1);
  }
  return (
    <div className={styles.shell} data-section={section ?? undefined}>
      <Sidebar appName={appName} items={items} log={log} hint={hint} shortcut={shortcut} footer={footer} profile={profile} />
      <div className={styles.content}>
        {banner ? (
          <div className={styles.banner}>
            <Text variant="small" as="p" tone="warning" center>
              {banner}
            </Text>
          </div>
        ) : null}
        <div className={styles.main} data-fade={fade && swaps ? swaps % 2 : undefined}>
          {children}
        </div>
      </div>
      <NavBar items={items.filter((i) => i.phone !== false)} label={appName} log={log} />
    </div>
  );
}
