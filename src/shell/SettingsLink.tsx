import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';
import { Avatar, HeaderLink } from '@/ui/kit';

/** The teacher's avatar (gear until a name or character exists) in every tab page header on phones; the sidebar has its own profile link. */
export function SettingsLink() {
  const t = useT();
  const { teacherName, teacherAvatar } = useSettings();
  const known = Boolean(teacherName.trim() || teacherAvatar);
  return (
    <HeaderLink to="/settings" label={t('ui.nav.settings')} icon="settings">
      {known ? <Avatar name="" seed="teacher" avatar={teacherAvatar} size={36} /> : null}
    </HeaderLink>
  );
}
