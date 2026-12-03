/**
 * Brand moment: a slowly rotating multicolor ring around a solid fill. Used for the "Log lesson" button only.
 * Reduced motion → the same ring, static. The rotation runs on the UI thread and never touches layout.
 */
import { LinearGradient } from 'expo-linear-gradient';
import { type ReactNode, useEffect } from 'react';
import { type StyleProp, View, type ViewStyle } from 'react-native';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';

import { RAINBOW } from './theme';

const LOOP = [...RAINBOW, RAINBOW[0]] as unknown as readonly [string, string, ...string[]];

export function RainbowRing({
  width,
  height = width,
  radius,
  thickness = 3,
  fill,
  style,
  children,
}: {
  width: number;
  height?: number;
  radius: number;
  thickness?: number;
  /** Solid color inside the ring. */
  fill: string;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(0);
  useEffect(() => {
    if (reduced) {
      cancelAnimation(turn);
      return;
    }
    turn.value = withRepeat(withTiming(360, { duration: 9000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(turn);
  }, [reduced, turn]);
  const spin = useAnimatedStyle(() => ({ transform: [{ rotate: `${turn.value}deg` }] }));
  const side = Math.ceil(Math.hypot(width, height)) + 2;
  return (
    <View style={[{ width, height, borderRadius: radius, overflow: 'hidden' }, style]}>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', width: side, height: side, left: (width - side) / 2, top: (height - side) / 2 }, spin]}>
        <LinearGradient colors={LOOP} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }} />
      </Animated.View>
      <View
        style={{
          position: 'absolute',
          top: thickness,
          left: thickness,
          right: thickness,
          bottom: thickness,
          borderRadius: Math.max(0, radius - thickness),
          backgroundColor: fill,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
        }}>
        {children}
      </View>
    </View>
  );
}
