import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';
import { Icon, type IconName, type PressState, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { agoText } from './messages';
import { useSyncStatus } from './status';

/** Re-render every `ms` so "2 min ago" stays true. */
export function useNow(ms = 30_000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

/** Sidebar footer: one quiet line about where data syncs. Tap opens Settings. */
export function SyncBadge() {
  const t = useT();
  const { c } = useTheme();
  const s = useSyncStatus();
  const now = useNow();

  const target = s.kind === 'folder' ? t('settings.sync.short.folder') : s.kind === 'gdrive' ? t('settings.sync.short.gdrive') : t('settings.sync.short.webdav');
  let icon: IconName = 'hard-drive';
  let color = c.muted;
  let text = t('settings.sync.badge.local');
  if (s.kind !== 'none') {
    if (s.state === 'syncing') [icon, text] = ['refresh-cw', t('settings.sync.badge.syncing')];
    else if (s.state === 'idle') {
      icon = 'check';
      text = s.lastSyncedAt ? t('settings.sync.badge.synced', { ago: agoText(t, s.lastSyncedAt, now), target }) : t('settings.sync.badge.waiting', { target });
    } else [icon, color, text] = ['alert-circle', c.warning, t('settings.sync.badge.attention', { target })];
  }

  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={text}
      onPress={() => router.push('/settings')}
      style={(st) => {
        const { hovered } = st as PressState;
        return { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: hovered ? c.surfaceAlt : 'transparent' };
      }}>
      <Icon name={icon} size={15} color={color} />
      <View style={{ flex: 1 }}>
        <Text variant="small" color={color} numberOfLines={2}>
          {text}
        </Text>
      </View>
    </Pressable>
  );
}
