import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '@/ui/theme';

const COUNT = 22;

/** One-shot, non-interactive burst from the center. Renders nothing under reduced motion. */
export function Confetti() {
  const reduced = useReducedMotion();
  const { palette } = useTheme();
  if (reduced) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: COUNT }, (_, i) => (
        <Piece key={i} i={i} color={palette[i % palette.length].fg} />
      ))}
    </View>
  );
}

function Piece({ i, color }: { i: number; color: string }) {
  const p = useSharedValue(0);
  // Deterministic spread: golden-angle fan, distance/size vary with index.
  const angle = i * 2.399963;
  const dist = 90 + ((i * 37) % 80);
  const round = i % 3 === 0;
  useEffect(() => {
    p.value = withDelay((i % 6) * 25, withTiming(1, { duration: 900 + (i % 5) * 80, easing: Easing.out(Easing.cubic) }));
  }, [i, p]);
  const style = useAnimatedStyle(() => ({
    opacity: 1 - Math.max(0, (p.value - 0.55) / 0.45),
    transform: [
      { translateX: Math.cos(angle) * dist * p.value },
      { translateY: Math.sin(angle) * dist * p.value + 40 * p.value * p.value },
      { rotate: `${p.value * (i % 2 ? 260 : -260)}deg` },
      { scale: p.value < 0.1 ? p.value * 10 : 1 },
    ],
  }));
  return (
    <Animated.View
      style={[
        styles.piece,
        { backgroundColor: color, borderRadius: round ? 5 : 2, width: round ? 10 : 7, height: round ? 10 : 14 },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  piece: { position: 'absolute', top: '50%', left: '50%', marginLeft: -5, marginTop: -5 },
});
