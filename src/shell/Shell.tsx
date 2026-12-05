import { type ReactNode, useEffect } from 'react';

import { useDbStatus } from '@/db/db';
import { useSettings } from '@/db/settings';
import { LockButton } from '@/features/privacy/Lock';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { InstallButton } from '@/pwa/Install';
import { SyncBadge } from '@/sync/SyncBadge';
import { AppShell, Avatar, type IconName, SidebarItem, type SectionKey } from '@/ui/kit';

export interface TabDef {
  to: string;
  label: string;
  icon: IconName;
  section: SectionKey;
  /** Phone tab bar entry; Settings sits behind the header avatar there. */
  phone?: boolean;
}

export const TABS: TabDef[] = [
  { to: '/', label: 'common.tabs.today', icon: 'sun', section: 'today' },
  { to: '/calendar', label: 'ui.nav.calendar', icon: 'calendar', section: 'calendar' },
  { to: '/students', label: 'common.tabs.students', icon: 'users', section: 'students' },
  { to: '/money', label: 'common.tabs.earnings', icon: 'bar-chart-2', section: 'money' },
  { to: '/settings', label: 'common.tabs.settings', icon: 'settings', section: 'settings', phone: false },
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

/**
 * Responsive shell, composed from the kit's `AppShell`: phone tab bar with the Log button, wide sidebar with the sync badge, Lock / Install
 * entries and the teacher's profile. `data-section` on the root gives every screen its section hue; sheets inherit it.
 */
export function Shell({ section, children }: { section: SectionKey | null; children: ReactNode }) {
  const t = useT();
  const { memory } = useDbStatus();
  const { teacherName, teacherAvatar } = useSettings();
  useLogShortcut();
  const known = Boolean(teacherName.trim() || teacherAvatar);

  return (
    <AppShell
      section={section}
      items={TABS.map((tab) => ({ ...tab, label: t(tab.label) }))}
      appName={t('common.appName')}
      log={{ to: '/log', label: t('common.logLesson'), onOpen: () => openModal('/log') }}
      hint={t('common.logLessonShortcut')}
      shortcut="N"
      banner={memory ? t('ui.memory') : undefined}
      footer={
        <>
          <LockButton variant="side" />
          <InstallButton variant="side" />
          <SyncBadge />
        </>
      }
      profile={
        known ? <SidebarItem profile to="/settings" label={teacherName.trim() || t('settings.profile.title')} leading={<Avatar name="" seed="teacher" avatar={teacherAvatar} size={36} />} /> : null
      }>
      {children}
    </AppShell>
  );
}
