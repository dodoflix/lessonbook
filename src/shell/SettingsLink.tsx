import { Link } from 'react-router';

import { useT } from '@/i18n';
import { Icon } from '@/ui/kit';

import styles from './SettingsLink.module.css';

/** Gear for the Today header on phones (Settings has no tab there); hidden once the sidebar shows it. */
export function SettingsLink() {
  const t = useT();
  return (
    <Link to="/settings" className={styles.gear} aria-label={t('ui.nav.settings')} title={t('ui.nav.settings')}>
      <Icon name="settings" size={20} />
    </Link>
  );
}
