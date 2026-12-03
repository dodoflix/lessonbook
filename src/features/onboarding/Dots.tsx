import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring } from 'react-native-reanimated';

import { space, useTheme } from '@/ui/theme';

/** Progress dots: the current one stretches into a pill with a spring. */
export function Dots({ step, total, label }: { step: number; total: number; label: string }) {
  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
      {Array.from({ length: total }, (_, i) => (
        <Dot key={i} active={i === step} done={i < step} />
      ))}
    </View>
  );
}

function Dot({ active, done }: { active: boolean; done: boolean }) {
  const { c } = useTheme();
  const reduced = useReducedMotion();
  const style = useAnimatedStyle(() => {
    const width = active ? 26 : 8;
    return { width: reduced ? width : withSpring(width, { damping: 16, stiffness: 220 }) };
  });
  const bg = useAnimatedStyle(() => ({
    backgroundColor: active ? c.accent : done ? c.accentSoft : c.border,
  }));
  return <Animated.View style={[{ height: 8, borderRadius: 4 }, style, bg]} />;
}
