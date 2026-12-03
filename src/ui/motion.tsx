/**
 * Motion system. Snappy (150–280 ms), exponential ease-out or critically damped springs, never blocks input.
 * Reduced motion: no movement anywhere (opacity-only or instant); press feedback falls back to opacity.
 */
import * as Haptics from 'expo-haptics';
import { type ReactNode, useEffect, useState } from 'react';
import { Platform, Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSpring, withTiming } from 'react-native-reanimated';

/** Exponential ease-out: confident arrivals. */
export const ease = Easing.bezier(0.16, 1, 0.3, 1);
/** Fast exit curve. */
export const easeIn = Easing.bezier(0.5, 0, 0.75, 0);

/** Light tap on native for primary actions. */
export function haptic() {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

/** Web pressables report hover/focus; native ignores them. */
export type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

/** A tap on a touch screen leaves `hovered` stuck until the next tap elsewhere, so only pointer devices hover. */
export const canHover = () => Platform.OS !== 'web' || typeof matchMedia !== 'function' || matchMedia('(hover: hover)').matches;

export const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type ScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle> | ((s: PressState) => StyleProp<ViewStyle>);
  children?: ReactNode;
  /** Scale while pressed; closer to 1 for big surfaces. */
  scaleTo?: number;
};

/** Pressable with spring press feedback (scale) and hover/focus/pressed state passed to `style`. */
export function PressableScale({ style, scaleTo = 0.96, onPressIn, onPressOut, onHoverIn, onHoverOut, onFocus, onBlur, children, ...rest }: ScaleProps) {
  const reduced = useReducedMotion();
  const scale = useSharedValue(1);
  const [st, setSt] = useState<PressState>({ pressed: false, hovered: false, focused: false });
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const set = (p: Partial<PressState>) => setSt((s) => ({ ...s, ...p }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={(e) => {
        set({ pressed: true });
        if (!reduced) scale.value = withSpring(scaleTo, { damping: 22, stiffness: 520, mass: 0.5 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        set({ pressed: false });
        if (!reduced) scale.value = withSpring(1, { damping: 13, stiffness: 340, mass: 0.6 });
        onPressOut?.(e);
      }}
      onHoverIn={(e) => {
        if (canHover()) set({ hovered: true });
        onHoverIn?.(e);
      }}
      onHoverOut={(e) => {
        set({ hovered: false });
        onHoverOut?.(e);
      }}
      onFocus={(e) => {
        set({ focused: true });
        onFocus?.(e);
      }}
      onBlur={(e) => {
        set({ focused: false });
        onBlur?.(e);
      }}
      style={[typeof style === 'function' ? style(st) : style, anim, reduced && st.pressed && { opacity: 0.7 }]}>
      {children}
    </AnimatedPressable>
  );
}

/**
 * Eases its child in on mount: rise + fade with a capped stagger by `index` (fade only when reduced).
 * Shared-value driven rather than Reanimated `entering`, which pulls elements out of flow on web.
 */
export function Reveal({ index = 0, style, children }: { index?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withDelay(reduced ? 0 : Math.min(index, 8) * 32, withTiming(1, { duration: reduced ? 140 : 280, easing: ease }));
  }, [index, reduced, p]);
  const anim = useAnimatedStyle(() => (reduced ? { opacity: p.value } : { opacity: p.value, transform: [{ translateY: (1 - p.value) * 12 }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/**
 * Enter by sliding `from` px horizontally (negative = from the left) while fading in. Re-key the
 * element to replay. Shared values instead of Reanimated `entering`: on web, layout animations on a
 * re-keyed view can leave the previous view painted.
 */
export function SlideIn({ from = 48, style, children }: { from?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    p.value = withTiming(1, { duration: reduced ? 150 : 320, easing: ease });
  }, [reduced, p]);
  const anim = useAnimatedStyle(() => (reduced ? { opacity: p.value } : { opacity: p.value, transform: [{ translateX: (1 - p.value) * from }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

/** Springy pop-in for hero elements; appears instantly under reduced motion. */
export function Pop({ delay = 0, style, children }: { delay?: number; style?: StyleProp<ViewStyle>; children: ReactNode }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) p.value = withDelay(delay, withSpring(1, { damping: 12, stiffness: 180 }));
  }, [delay, reduced, p]);
  const anim = useAnimatedStyle(() => ({ opacity: Math.min(1, p.value * 2), transform: [{ scale: 0.6 + 0.4 * p.value }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}
