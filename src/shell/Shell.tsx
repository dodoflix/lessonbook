import { type ReactNode, useEffect } from 'react';
import { Link, NavLink } from 'react-router';

import { useDbStatus } from '@/db/db';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { SyncBadge } from '@/sync/SyncBadge';
import { Icon, type IconName, IconBadge, RainbowRing, type SectionKey, Text } from '@/ui/kit';

import styles from './Shell.module.css';

export interface TabDef {
  to: string;
  label: string;
  icon: IconName;
  section: SectionKey;
}

export const TABS: TabDef[] = [
  { to: '/', label: 'common.tabs.today', icon: 'sun', section: 'today' },
  { to: '/calendar', label: 'ui.nav.calendar', icon: 'calendar', section: 'calendar' },
  { to: '/students', label: 'common.tabs.students', icon: 'users', section: 'students' },
  { to: '/money', label: 'common.tabs.earnings', icon: 'bar-chart-2', section: 'money' },
  { to: '/settings', label: 'common.tabs.settings', icon: 'settings', section: 'settings' },
];

/** Section of a pathname (first segment); null outside the workspace (onboarding, oauth). */
export function sectionOf(pathname: string): SectionKey | null {
  const seg = pathname.split('/')[1] ?? '';
  return TABS.find((t) => t.to === `/${seg}`)?.section ?? null;
}

/** N opens the logger from anywhere outside inputs and while no sheet is open. */
function useLogShortcut() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(el.tagName) || el.isContentEditable || document.querySelector('dialog[open]')) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        openModal('/log');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

const logLabel = 'common.logLesson';

/**
 * Responsive shell. Phones: bottom tab bar with a central "Log lesson" button in the thumb zone
 * (Settings lives behind the gear in the Today header). >= 768px: left sidebar with the log button on top,
 * sync badge and Settings. `data-section` on the root gives every screen its section hue; sheets inherit it.
 */
export function Shell({ section, children }: { section: SectionKey | null; children: ReactNode }) {
  const t = useT();
  const { memory } = useDbStatus();
  useLogShortcut();

  const phoneTabs = TABS.filter((tab) => tab.to !== '/settings');
  const item = (tab: TabDef, icon: boolean) => (
    <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className={styles.item} data-section={tab.section}>
      {icon ? (
        <>
          <span className={styles.pillWrap}>
            <span className={styles.pill} />
            <Icon name={tab.icon} size={22} />
          </span>
          <Text variant="caption" color="inherit">
            {t(tab.label)}
          </Text>
        </>
      ) : (
        <>
          <Icon name={tab.icon} size={19} />
          {t(tab.label)}
        </>
      )}
    </NavLink>
  );

  return (
    <div className={styles.shell} data-section={section ?? undefined}>
      <aside className={styles.side} aria-label={t('common.appName')}>
        <div className={styles.brand}>
          <IconBadge icon="book-open" size={36} />
          <Text variant="title" as="span" style={{ fontSize: 24, lineHeight: '30px' }}>
            {t('common.appName')}
          </Text>
        </div>
        <Link to="/log" onClick={(e) => { e.preventDefault(); openModal('/log'); }} className={styles.logo} title={t('common.logLessonShortcut')} aria-keyshortcuts="N">
          <RainbowRing width="100%" height={52} radius={26} thickness={3}>
            <span className={styles.logoBody}>
              <Icon name="plus" size={18} />
              <Text variant="bodyStrong" color="inherit" as="span">
                {t(logLabel)}
              </Text>
              <span className={styles.kbd} aria-hidden>
                N
              </span>
            </span>
          </RainbowRing>
        </Link>
        <div className={styles.gap} />
        {TABS.map((tab) => item(tab, false))}
        <div className={styles.spring} />
        <SyncBadge />
      </aside>

      <div className={styles.memoryWrap}>
        {memory ? (
          <Text variant="small" as="p" className={styles.memory}>
            {t('ui.memory')}
          </Text>
        ) : null}
        <div className={styles.main}>{children}</div>
      </div>

      <nav className={styles.bar} aria-label={t('common.appName')}>
        {phoneTabs.slice(0, 2).map((tab) => item(tab, true))}
        <div className={styles.fabSlot}>
          <Link to="/log" onClick={(e) => { e.preventDefault(); openModal('/log'); }} className={styles.fab} aria-label={t(logLabel)}>
            <RainbowRing width={64} radius={32} thickness={4}>
              <Icon name="plus" size={28} />
            </RainbowRing>
          </Link>
        </div>
        {phoneTabs.slice(2).map((tab) => item(tab, true))}
      </nav>
    </div>
  );
}
