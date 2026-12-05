import { NavLink } from 'react-router';

import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';
import { Avatar, Icon } from '@/ui/kit';

import styles from './SettingsLink.module.css';

/** The teacher's avatar (gear until a name or character exists) in every tab page header on phones; the sidebar has its own profile link. */
export function SettingsLink() {
  const t = useT();
  const { teacherName, teacherAvatar } = useSettings();
  const known = Boolean(teacherName.trim() || teacherAvatar);
  return (
    <NavLink to="/settings" className={styles.link} aria-label={t('ui.nav.settings')} title={t('ui.nav.settings')}>
      {known ? <Avatar name="" seed="teacher" avatar={teacherAvatar} size={36} /> : <Icon name="settings" size={20} />}
    </NavLink>
  );
}
