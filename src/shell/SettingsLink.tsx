import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';
import { useSyncIndicator } from '@/sync/indicator';
import { Avatar, HeaderLink } from '@/ui/kit';

/** The teacher's avatar (gear until a name or character exists) in every tab page header on phones; the sidebar has its own profile link. */
export function SettingsLink() {
  const t = useT();
  const { teacherName, teacherAvatar } = useSettings();
  const known = Boolean(teacherName.trim() || teacherAvatar);
  const drive = useSyncIndicator(); // a dot (and a longer name) only when Drive needs the teacher: the sidebar badge is not on phones
  return (
    <HeaderLink to="/settings" label={drive ? `${t('ui.nav.settings')}, ${drive.text}` : t('ui.nav.settings')} icon="settings" status={drive?.status}>
      {known ? <Avatar name="" seed="teacher" avatar={teacherAvatar} size={36} /> : null}
    </HeaderLink>
  );
}
