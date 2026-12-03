/**
 * Celebrations: a friendly toast with a small sparkle burst (bigger for milestones).
 * `celebrate()` can be called from anywhere; `<CelebrationHost />` is mounted once at the root.
 * Never modal: pointer events pass through, auto-dismisses, reduced motion → toast only (opacity).
 */
import * as Haptics from 'expo-haptics';
import { useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, type SharedValue, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';

import { ease } from './motion';
import { Icon, type IconName, Text } from './kit';
import { radius, space, useTheme } from './theme';

export type Celebration =
  | { kind: 'lesson'; name: string }
  | { kind: 'milestone'; count: number }
  | { kind: 'syllabus'; name: string };

type Listener = (c: Celebration) => void;
let listener: Listener | null = null;

/** Show a celebration (replaces any one still on screen). No-op until the host is mounted. */
export function celebrate(c: Celebration) {
  listener?.(c);
}

interface Particle { dx: number; dy: number; g: number; rot: number; w: number; h: number; round: boolean; color: number }

function makeParticles(n: number, near: number, far: number, gravity: number): Particle[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
    const d = near + Math.random() * (far - near);
    const s = 5 + Math.random() * 5;
    const round = Math.random() < 0.4;
    return { dx: Math.cos(a) * d, dy: Math.sin(a) * d, g: gravity * (0.6 + Math.random() * 0.8), rot: (Math.random() - 0.5) * 540, w: s, h: round ? s : s * 0.55, round, color: i };
  });
}

function Piece({ t, p, colors }: { t: SharedValue<number>; p: Particle; colors: string[] }) {
  const style = useAnimatedStyle(() => {
    const k = t.value;
    const e = 1 - (1 - k) * (1 - k) * (1 - k);
    return {
      opacity: k < 0.6 ? 1 : Math.max(0, 1 - (k - 0.6) / 0.4),
      transform: [{ translateX: p.dx * e }, { translateY: p.dy * e + p.g * k * k }, { rotate: `${p.rot * k}deg` }, { scale: Math.min(1, k * 10) }],
    };
  });
  return <Animated.View style={[{ position: 'absolute', left: -p.w / 2, top: -p.h / 2, width: p.w, height: p.h, borderRadius: p.round ? p.w : 2, backgroundColor: colors[p.color % colors.length] }, style]} />;
}

function Burst({ big }: { big: boolean }) {
  const { c, sections } = useTheme();
  const t = useSharedValue(0);
  const [parts] = useState(() => (big ? makeParticles(40, 90, 230, 150) : makeParticles(16, 50, 110, 30)));
  const colors = [sections.today.solid, sections.students.solid, sections.money.solid, sections.settings.solid, sections.calendar.solid, c.sun, c.accent];
  useEffect(() => {
    t.value = withTiming(1, { duration: big ? 1500 : 1000, easing: Easing.linear });
  }, [big, t]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0 }}>
      {parts.map((p, i) => (
        <Piece key={i} t={t} p={p} colors={colors} />
      ))}
    </View>
  );
}

function Toast({ item, onDone }: { item: Celebration; onDone: () => void }) {
  const { c, sections, shadows } = useTheme();
  const t = useT();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const big = item.kind !== 'lesson';
  const hold = big ? 2800 : 2000;

  useEffect(() => {
    p.value = withTiming(1, { duration: reduced ? 150 : 380, easing: ease });
    const out = setTimeout(() => {
      p.value = withTiming(0, { duration: 220 });
    }, hold);
    const done = setTimeout(onDone, hold + 240);
    if (big && Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    return () => {
      clearTimeout(out);
      clearTimeout(done);
    };
  }, [big, hold, onDone, p, reduced]);

  const style = useAnimatedStyle(() => (reduced ? { opacity: p.value } : { opacity: p.value, transform: [{ translateY: (1 - p.value) * -28 }, { scale: 0.92 + 0.08 * p.value }] }));

  const hue = item.kind === 'lesson' ? sections.money : item.kind === 'milestone' ? { ...sections.today, solid: c.sun } : sections.students;
  const icon: IconName = item.kind === 'lesson' ? 'check' : item.kind === 'milestone' ? 'award' : 'flag';
  const title =
    item.kind === 'lesson' ? t('ui.celebrate.lesson.title') : item.kind === 'milestone' ? t('ui.celebrate.milestone.title', { count: item.count }) : t('ui.celebrate.syllabus.title');
  const body =
    item.kind === 'lesson' ? item.name : item.kind === 'milestone' ? t('ui.celebrate.milestone.body') : t('ui.celebrate.syllabus.body', { name: item.name });

  return (
    <Animated.View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.toast, shadows.float, { backgroundColor: c.surface, borderColor: c.border, paddingVertical: big ? space.lg : space.md }, style]}>
      <View style={[styles.badge, { backgroundColor: hue.solid, width: big ? 48 : 40, height: big ? 48 : 40, borderRadius: big ? 24 : 20 }]}>
        <Icon name={icon} size={big ? 24 : 20} color={hue.ink} />
        {reduced ? null : <Burst big={big} />}
      </View>
      <View style={{ flexShrink: 1 }}>
        <Text variant={big ? 'heading' : 'bodyStrong'} numberOfLines={2}>
          {title}
        </Text>
        <Text variant="small" color={c.muted} numberOfLines={2}>
          {body}
        </Text>
      </View>
    </Animated.View>
  );
}

export function CelebrationHost() {
  const insets = useSafeAreaInsets();
  const [item, setItem] = useState<{ id: number; c: Celebration } | null>(null);
  useEffect(() => {
    let n = 0;
    listener = (c) => setItem({ id: ++n, c });
    return () => {
      listener = null;
    };
  }, []);
  if (!item) return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.host, { paddingTop: insets.top + space.md }]}>
      <Toast key={item.id} item={item.c} onDone={() => setItem((s) => (s?.id === item.id ? null : s))} />
    </View>
  );
}

const styles = StyleSheet.create({
  host: { alignItems: 'center', zIndex: 1000, elevation: 1000 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: space.md, maxWidth: 420, marginHorizontal: space.lg, paddingLeft: space.md, paddingRight: space.xl, borderRadius: radius.xl, borderWidth: StyleSheet.hairlineWidth },
  badge: { alignItems: 'center', justifyContent: 'center' },
});
