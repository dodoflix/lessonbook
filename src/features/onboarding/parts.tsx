import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';

import { Avatar, Icon, type IconName, Text } from '@/ui/kit';
import { Pop, PressableScale } from '@/ui/motion';
import { radius, type SectionKey, space, useTheme } from '@/ui/theme';

/** Big rounded tile with an icon in a section hue; pops in. */
export function Hero({ icon, tint, delay }: { icon: IconName; tint: SectionKey; delay?: number }) {
  const { sections } = useTheme();
  const h = sections[tint];
  return (
    <Pop delay={delay} style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: h.solid, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Icon name={icon} size={40} color={h.ink} />
    </Pop>
  );
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs, alignItems: 'center' }}>
      <Text variant="title" style={{ textAlign: 'center' }}>{title}</Text>
      {subtitle ? <Text color={c.muted} style={{ textAlign: 'center' }}>{subtitle}</Text> : null}
    </View>
  );
}

/** Big selectable tile: icon, one-word title, tiny hint. Two of these side by side carry a whole decision. */
export function ChoiceCard({ icon, tint, title, hint, selected, onPress, label }: { icon: IconName; tint: SectionKey; title: string; hint?: string; selected: boolean; onPress: () => void; label?: string }) {
  const { c, sections } = useTheme();
  const h = sections[tint];
  return (
    <PressableScale
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label ?? (hint ? `${title}, ${hint}` : title)}
      onPress={onPress}
      scaleTo={0.97}
      style={{
        flex: 1,
        minHeight: 148,
        padding: space.lg,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: selected ? h.solid : 'transparent',
        backgroundColor: selected ? h.bg : c.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space.sm,
      }}>
      <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: selected ? h.solid : c.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name={icon} size={28} color={selected ? h.ink : h.fg} />
      </View>
      <Text variant="bodyStrong" color={selected ? h.fg : c.text} style={{ textAlign: 'center' }}>{title}</Text>
      {hint ? <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>{hint}</Text> : null}
      {selected ? (
        <View style={{ position: 'absolute', top: space.sm, right: space.sm, width: 22, height: 22, borderRadius: 11, backgroundColor: h.solid, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="check" size={14} color={h.ink} />
        </View>
      ) : null}
    </PressableScale>
  );
}

/** A character that bobs forever (instant/static under reduced motion). */
function Bob({ delay, amp = 8, children }: { delay: number; amp?: number; children: React.ReactNode }) {
  const reduced = useReducedMotion();
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    y.value = withDelay(delay, withRepeat(withSequence(withTiming(-amp, { duration: 700, easing: Easing.inOut(Easing.quad) }), withTiming(0, { duration: 700, easing: Easing.inOut(Easing.quad) })), -1));
  }, [reduced, delay, amp, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

const CREW = [
  { seed: 'crew-a', size: 64, lift: 14 },
  { seed: 'crew-b', size: 78, lift: 4 },
  { seed: 'crew-c', size: 96, lift: 0 },
  { seed: 'crew-d', size: 78, lift: 4 },
  { seed: 'crew-e', size: 64, lift: 14 },
];

/** A little group of characters popping in and bobbing, like they're waving hello. */
export function Crew() {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', height: 116 }}>
      {CREW.map((p, i) => (
        <Pop key={p.seed} delay={i * 90} style={{ marginHorizontal: -6, marginBottom: p.lift, zIndex: i === 2 ? 2 : 1 }}>
          <Bob delay={600 + i * 140}>
            <View style={{ borderRadius: p.size, borderWidth: 3, borderColor: c.bg }}>
              <Avatar name="" seed={p.seed} size={p.size} />
            </View>
          </Bob>
        </Pop>
      ))}
    </View>
  );
}
