import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { Button, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { reloadForUpdate, useUpdateReady } from './register';

/** "Update available — Reload": shown on web when a new service worker is waiting. Mounted once at the root. */
export function UpdateToast() {
  const ready = useUpdateReady();
  const { c, shadows } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  if (!ready) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { paddingBottom: insets.bottom + space.xxxl + space.xxl }]}>
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.toast, shadows.float, { backgroundColor: c.surface, borderColor: c.border }]}>
        <Text variant="bodyStrong">{t('ui.update.title')}</Text>
        <Button kind="primary" label={t('ui.update.reload')} onPress={reloadForUpdate} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', alignItems: 'center', zIndex: 1001, elevation: 1001 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginHorizontal: space.lg, paddingVertical: space.sm, paddingLeft: space.lg, paddingRight: space.sm, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
});
