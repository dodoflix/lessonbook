import { router } from 'expo-router';
import { TabList, TabSlot, TabTrigger, type TabTriggerSlotProps, Tabs } from 'expo-router/ui';
import { type ComponentProps, type ReactNode, useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Screen } from 'react-native-screens';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { SyncBadge } from '@/sync/SyncBadge';
import { haptic, ease, PressableScale } from '@/ui/motion';
import { RainbowRing } from '@/ui/rainbow';
import { Icon, type IconName, IconBadge, TabBarInset, Text } from '@/ui/kit';
import { radius, type SectionKey, SectionProvider, setActiveSection, space, useLayout, useTheme } from '@/ui/theme';

type TabDef = { name: string; href: '/' | '/calendar' | '/students' | '/money' | '/settings'; label: string; icon: IconName; section: SectionKey };

const TABS: TabDef[] = [
  { name: 'index', href: '/', label: 'common.tabs.today', icon: 'sun', section: 'today' },
  { name: 'calendar', href: '/calendar', label: 'ui.nav.calendar', icon: 'calendar', section: 'calendar' },
  { name: 'students', href: '/students', label: 'common.tabs.students', icon: 'users', section: 'students' },
  { name: 'money', href: '/money', label: 'common.tabs.earnings', icon: 'bar-chart-2', section: 'money' },
  { name: 'settings', href: '/settings', label: 'common.tabs.settings', icon: 'settings', section: 'settings' },
];

const PHONE_BAR = 68;

/** Fade + settle the focused tab's screen in (tab switch crossfade); reduced motion → opacity only. */
function FocusFade({ focused, children }: { focused: boolean; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = focused ? withTiming(1, { duration: 240, easing: ease }) : 0;
  }, [focused, p]);
  const style = useAnimatedStyle(() => (reduced ? { opacity: p.value } : { opacity: p.value, transform: [{ translateY: (1 - p.value) * 8 }] }));
  return <Animated.View style={[{ flex: 1 }, style]}>{children}</Animated.View>;
}

/** Gives a tab's screens its section hue (buttons, chips, focus) and remembers it for sheets opened from it. */
function TabScreen({ section, focused, children }: { section: SectionKey; focused: boolean; children: ReactNode }) {
  useEffect(() => {
    if (focused) setActiveSection(section);
  }, [focused, section]);
  return (
    <SectionProvider section={section}>
      <FocusFade focused={focused}>{children}</FocusFade>
    </SectionProvider>
  );
}

const renderTab: NonNullable<ComponentProps<typeof TabSlot>['renderFn']> = (descriptor, { isFocused, loaded, detachInactiveScreens }) => {
  const { lazy = true, unmountOnBlur } = descriptor.options;
  if ((unmountOnBlur && !isFocused) || (lazy && !loaded && !isFocused)) return <View key={descriptor.route.key} />;
  return (
    <Screen
      key={descriptor.route.key}
      enabled={detachInactiveScreens}
      activityState={isFocused ? 2 : 0}
      freezeOnBlur={false}
      style={[styles.screen, isFocused ? styles.focused : styles.unfocused]}>
      <TabScreen section={TABS.find((tab) => tab.name === descriptor.route.name)?.section ?? 'today'} focused={isFocused}>
        {descriptor.render()}
      </TabScreen>
    </Screen>
  );
};

/**
 * Responsive shell. Phones: bottom tab bar with a central "Log lesson" button in the thumb zone
 * (Settings lives behind the gear in the Today header). Tablets/desktop: left sidebar with the log
 * button on top. Each section has its own hue. Web: press N anywhere to log a lesson.
 */
export default function TabsLayout() {
  const { c, shadows } = useTheme();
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

  const triggers = TABS.filter((tab) => wide || tab.name !== 'settings').map((tab) => (
    <TabTrigger key={tab.name} name={tab.name} href={tab.href} asChild>
      {wide ? <SideItem tab={tab} label={t(tab.label)} /> : <BarItem tab={tab} label={t(tab.label)} />}
    </TabTrigger>
  ));

  if (wide) {
    return (
      <Tabs style={{ flexDirection: 'row', flex: 1, backgroundColor: c.bg }}>
        <TabList style={StyleSheet.flatten([styles.sidebar, { backgroundColor: c.surface, borderRightColor: c.border, paddingTop: insets.top + space.xl }])}>
          <View style={styles.brand}>
            <IconBadge icon="book-open" size={36} />
            <Text variant="title" style={{ fontSize: 24, lineHeight: 30 }}>
              {t('common.appName')}
            </Text>
          </View>
          <LogButton wide />
          <View style={{ height: space.lg }} />
          {triggers}
          <View style={{ flex: 1 }} />
          <SyncBadge />
        </TabList>
        <TabSlot style={{ flex: 1 }} renderFn={renderTab} />
      </Tabs>
    );
  }

  return (
    <TabBarInset value={PHONE_BAR}>
      <Tabs style={{ flex: 1, backgroundColor: c.bg }}>
        <TabSlot style={{ flex: 1 }} renderFn={renderTab} />
        <TabList asChild>
          <View
            style={StyleSheet.flatten([
              styles.bar,
              shadows.float,
              { backgroundColor: c.surface, borderTopColor: c.border, paddingBottom: insets.bottom, height: PHONE_BAR + insets.bottom },
            ])}>
            {triggers.slice(0, 2)}
            <LogButton />
            {triggers.slice(2)}
            {/* Settings is reached from the Today header; the trigger only registers the route. */}
            <TabTrigger name="settings" href="/settings" asChild>
              <Unlisted />
            </TabTrigger>
          </View>
        </TabList>
      </Tabs>
    </TabBarInset>
  );
}

function Unlisted(_: Partial<TabTriggerSlotProps>) {
  return null;
}

// TabList/TabTrigger slots require flattened (non-array) child styles.
// ref from the slot is typed for View; PressableScale does not need it.
type ItemProps = TabTriggerSlotProps & { tab: TabDef; label: string };

/** Section-colored highlight that eases in when its tab becomes active. */
function useActive(isFocused?: boolean) {
  const reduced = useReducedMotion();
  const p = useSharedValue(isFocused ? 1 : 0);
  useEffect(() => {
    p.value = reduced ? withTiming(isFocused ? 1 : 0, { duration: 120 }) : withSpring(isFocused ? 1 : 0, { damping: 16, stiffness: 260, mass: 0.7 });
  }, [isFocused, reduced, p]);
  return { p, reduced };
}

function BarItem({ tab, label, isFocused, ref: _ref, ...props }: ItemProps) {
  const { c, sections } = useTheme();
  const h = sections[tab.section];
  const { p, reduced } = useActive(isFocused);
  const pill = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleX: reduced ? 1 : 0.5 + 0.5 * p.value }] }));
  const icon = useAnimatedStyle(() => ({ transform: [{ translateY: reduced ? 0 : -2 * p.value }] }));
  const color = isFocused ? h.fg : c.muted;
  return (
    <PressableScale {...props} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: isFocused }} scaleTo={0.9} style={styles.barItem}>
      <View style={styles.pillWrap}>
        <Animated.View style={[styles.pill, { backgroundColor: h.bg }, pill]} />
        <Animated.View style={icon}>
          <Icon name={tab.icon} size={22} color={color} />
        </Animated.View>
      </View>
      <Text variant="caption" color={color}>
        {label}
      </Text>
    </PressableScale>
  );
}

function SideItem({ tab, label, isFocused, ref: _ref, ...props }: ItemProps) {
  const { c, sections } = useTheme();
  const h = sections[tab.section];
  const { p, reduced } = useActive(isFocused);
  const bg = useAnimatedStyle(() => ({ opacity: p.value, transform: [{ scaleX: reduced ? 1 : 0.96 + 0.04 * p.value }] }));
  return (
    <PressableScale
      {...props}
      accessibilityRole="tab"
      accessibilityState={{ selected: isFocused }}
      scaleTo={0.97}
      style={({ hovered }) => [styles.sideItem, !isFocused && hovered && { backgroundColor: c.surfaceAlt }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius.pill, backgroundColor: h.bg }, bg]} />
      <Icon name={tab.icon} size={19} color={isFocused ? h.fg : c.muted} />
      <Text variant="label" color={isFocused ? h.fg : c.text}>
        {label}
      </Text>
    </PressableScale>
  );
}

function LogButton({ wide }: { wide?: boolean }) {
  const { c, shadows } = useTheme();
  const t = useT();
  const open = () => {
    haptic();
    router.push('/log');
  };
  if (wide) {
    return (
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('common.logLessonShortcut')}
        onPress={open}
        scaleTo={0.97}
        style={({ hovered }) => [shadows.card, { borderRadius: radius.pill, opacity: hovered ? 0.94 : 1 }]}>
        <RainbowRing width={SIDE_W} height={52} radius={26} thickness={3} fill={c.text} style={{ alignSelf: 'center' }}>
          <View style={styles.sideLog}>
            <Icon name="plus" size={18} color={c.bg} />
            <Text variant="bodyStrong" color={c.bg} style={{ flex: 1 }}>
              {t('common.logLesson')}
            </Text>
            {Platform.OS === 'web' ? (
              <Text variant="caption" color={c.bg} style={[styles.kbd, { borderColor: c.bg }]}>
                N
              </Text>
            ) : null}
          </View>
        </RainbowRing>
      </PressableScale>
    );
  }
  return (
    <View style={styles.fabSlot}>
      <PressableScale
        accessibilityRole="button"
        accessibilityLabel={t('common.logLesson')}
        onPress={open}
        scaleTo={0.9}
        style={[styles.fab, shadows.raised]}>
        <RainbowRing width={64} radius={32} thickness={4} fill={c.text}>
          <Icon name="plus" size={28} color={c.bg} />
        </RainbowRing>
      </PressableScale>
    </View>
  );
}

const SIDE_W = 248 - space.md * 2;

const styles = StyleSheet.create({
  screen: { flex: 1, position: 'relative', height: '100%' },
  focused: { zIndex: 1, display: 'flex', flexShrink: 0, flexGrow: 1 },
  unfocused: { zIndex: -1, display: 'none', flexShrink: 1, flexGrow: 0 },
  sidebar: { flexDirection: 'column', alignItems: 'stretch', justifyContent: 'flex-start', width: 248, paddingHorizontal: space.md, paddingBottom: space.lg, borderRightWidth: StyleSheet.hairlineWidth, gap: 4 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, marginBottom: space.xl },
  sideItem: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 46, paddingHorizontal: space.lg, borderRadius: radius.pill },
  sideLog: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flex: 1, paddingHorizontal: space.lg },
  kbd: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 6, opacity: 0.85 },
  bar: { flexDirection: 'row', alignItems: 'flex-start', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: StyleSheet.hairlineWidth },
  barItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, height: PHONE_BAR },
  pillWrap: { width: 58, height: 32, alignItems: 'center', justifyContent: 'center' },
  pill: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius.pill },
  fabSlot: { flex: 1, alignItems: 'center', height: PHONE_BAR },
  fab: { width: 64, height: 64, marginTop: -18, borderRadius: 32 },
});
