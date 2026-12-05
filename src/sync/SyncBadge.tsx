import { useEffect, useState } from 'react';
import { Link } from 'react-router';

import { useT } from '@/i18n';
import { Icon, type IconName, Text } from '@/ui/kit';

import styles from './SyncBadge.module.css';
import { agoText } from './messages';
import { useSyncState } from './status';

/** Re-render every `ms` so "2 min ago" stays true. */
export function useClock(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Sidebar footer: one quiet line about where data syncs. Click opens Settings. */
export function SyncBadge() {
  const t = useT();
  const s = useSyncState();
  const now = useClock();

  let icon: IconName = 'hard-drive';
  let warn = false;
  let text = t('settings.sync.badge.local');
  if (s.connected) {
    if (s.state === 'syncing') [icon, text] = ['refresh-cw', t('settings.sync.badge.syncing')];
    else if (s.state === 'offline') [icon, text] = ['cloud-off', t('settings.sync.badge.offline')];
    else if (s.needsSignIn && s.error === 'auth') [icon, text] = ['log-in', t('settings.sync.badge.reconnect')]; // calm: nothing is lost, one tap in Settings
    else if (s.pending) [icon, text] = ['cloud', t('settings.sync.badge.pending')]; // renews quietly at the next launch
    else if (s.state === 'error') [icon, warn, text] = ['alert-circle', true, t('settings.sync.badge.attention')];
    else [icon, text] = ['check', s.lastSyncedAt ? t('settings.sync.badge.synced', { ago: agoText(t, s.lastSyncedAt, now) }) : t('settings.sync.badge.waiting')];
  }
  return (
    <Link to="/settings" className={[styles.badge, warn && styles.warn].filter(Boolean).join(' ')}>
      <Icon name={icon} size={15} />
      <Text variant="small" lines={2} color="inherit">
        {text}
      </Text>
    </Link>
  );
}
