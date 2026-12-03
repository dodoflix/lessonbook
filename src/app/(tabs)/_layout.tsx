import { router } from 'expo-router';
import { TabList, TabSlot, TabTrigger, type TabTriggerSlotProps, Tabs } from 'expo-router/ui';
import { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { SyncBadge } from '@/sync/SyncBadge';
import { Icon, type IconName, type PressState, TabBarInset, Text } from '@/ui/kit';
import { radius, space, useLayout, useTheme } from '@/ui/theme';

const TABS: { name: string; href: '/' | '/students' | '/money' | '/settings'; label: string; icon: IconName }[] = [
  { name: 'index', href: '/', label: 'common.tabs.today', icon: 'sun' },
  { name: 'students', href: '/students', label: 'common.tabs.students', icon: 'users' },
  { name: 'money', href: '/money', label: 'common.tabs.earnings', icon: 'bar-chart-2' },
  { name: 'settings', href: '/settings', label: 'common.tabs.settings', icon: 'settings' },
];

const PHONE_BAR = 64;

/**
 * Responsive shell. Phones: bottom tab bar with a central "Log lesson" button in the thumb zone.
 * Tablets/desktop: left sidebar with the log button on top. Web: press N anywhere to log a lesson.
 */
export default function TabsLayout() {
  const { c } = useTheme();
  const t = useT();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test(t.tagName) || t.isContentEditable) return;
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        router.push('/log');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const triggers = TABS.map((tab) => (
    <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
      {wide ? <SideItem icon={tab.icon} label={t(tab.label)} /> : <BarItem icon={tab.icon} label={t(tab.label)} />}
    </TabTrigger>
  ));

  if (wide) {
    return (
      <Tabs style={{ flexDirection: 'row', flex: 1, backgroundColor: c.bg }}>
        <TabList style={StyleSheet.flatten([styles.sidebar, { backgroundColor: c.surface, borderRightColor: c.border, paddingTop: insets.top + space.xl }])}>
          <Text variant="title" style={{ paddingHorizontal: space.md, marginBottom: space.xl }}>
            {t('common.appName')}
          </Text>
          <LogButton wide />
          <View style={{ height: space.lg }} />
          {triggers}
          <View style={{ flex: 1 }} />
          <SyncBadge />
        </TabList>
        <TabSlot style={{ flex: 1 }} />
      </Tabs>
    );
  }

  return (
    <TabBarInset value={PHONE_BAR}>
      <Tabs style={{ flex: 1, backgroundColor: c.bg }}>
        <TabSlot style={{ flex: 1 }} />
        <TabList asChild>
          <View style={StyleSheet.flatten([styles.bar, { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: insets.bottom, height: PHONE_BAR + insets.bottom }])}>
            {triggers.slice(0, 2)}
            <LogButton />
            {triggers.slice(2)}
          </View>
        </TabList>
      </Tabs>
    </TabBarInset>
  );
}

// TabList/TabTrigger slots require flattened (non-array) child styles.
// ref from the slot is typed for View; Pressable does not need it.
type ItemProps = TabTriggerSlotProps & { icon: IconName; label: string };

function BarItem({ icon, label, isFocused, ref: _ref, ...props }: ItemProps) {
  const { c } = useTheme();
  const color = isFocused ? c.accent : c.muted;
  return (
    <Pressable {...props} accessibilityRole="tab" accessibilityState={{ selected: isFocused }} style={styles.barItem}>
      <Icon name={icon} size={22} color={color} />
      <Text variant="caption" color={color}>
        {label}
      </Text>
    </Pressable>
  );
}

function SideItem({ icon, label, isFocused, ref: _ref, ...props }: ItemProps) {
  const { c } = useTheme();
  return (
    <Pressable
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      style={(s) => {
        const { hovered } = s as PressState;
        return [styles.sideItem, isFocused ? { backgroundColor: c.accentSoft } : hovered && { backgroundColor: c.surfaceAlt }];
      }}>
      <Icon name={icon} size={19} color={isFocused ? c.accent : c.muted} />
      <Text variant="label" color={isFocused ? c.accent : c.text}>
        {label}
      </Text>
    </Pressable>
  );
}

function LogButton({ wide }: { wide?: boolean }) {
  const { c } = useTheme();
  const t = useT();
  if (wide) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.logLessonShortcut')}
        onPress={() => router.push('/log')}
        style={(s) => [styles.sideLog, { backgroundColor: c.accent }, s.pressed && { opacity: 0.8 }]}>
        <Icon name="plus" size={18} color={c.accentText} />
        <Text variant="bodyStrong" color={c.accentText} style={{ flex: 1 }}>
          {t('common.logLesson')}
        </Text>
        {Platform.OS === 'web' ? (
          <Text variant="caption" color={c.accentText} style={[styles.kbd, { borderColor: c.accentText }]}>
            N
          </Text>
        ) : null}
      </Pressable>
    );
  }
  return (
    <View style={styles.barItem}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('common.logLesson')}
        onPress={() => router.push('/log')}
        style={(s) => [styles.fab, { backgroundColor: c.accent, shadowColor: c.shadow }, s.pressed && { transform: [{ scale: 0.94 }] }]}>
        <Icon name="plus" size={26} color={c.accentText} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', width: 232, paddingHorizontal: space.md, paddingBottom: space.lg, borderRightWidth: StyleSheet.hairlineWidth, gap: 2 },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 40, paddingHorizontal: space.md, borderRadius: radius.md },
  sideLog: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 46, paddingHorizontal: space.md, borderRadius: radius.md },
  kbd: { borderWidth: 1, borderRadius: 4, paddingHorizontal: 5, opacity: 0.8 },
  bar: { flexDirection: 'row', alignItems: 'flex-start', borderTopWidth: StyleSheet.hairlineWidth },
  barItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: PHONE_BAR },
  fab: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', shadowOpacity: 1, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4 },
});
