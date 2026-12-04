import { type ReactNode, useState } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Rect } from 'react-native-svg';

import { useT } from '@/i18n';
import { Chip, ChipRow, Text } from '@/ui/kit';
import { PressableScale } from '@/ui/motion';
import { radius, space, useLayout, useTheme } from '@/ui/theme';

import { Character, type CharacterView } from './Character';
import { BG_COLORS, HAIR_COLORS, OUTFIT_COLORS, SKINS } from './parts';
import { type AvatarKey, type AvatarSpec, COUNTS, randomAvatar } from './spec';

type Tab = 'hair' | 'face' | 'glasses' | 'outfit' | 'extras' | 'background';
const TABS: Tab[] = ['hair', 'face', 'glasses', 'outfit', 'extras', 'background'];
/** Accessories drawn in the chosen color (the rest have fixed colors). */
const COLORED_ACCESSORY = new Set([1, 2, 3, 6, 7]);

const TILE = 64;

/** Big live preview + randomize + category tabs. Controlled: `value` in, `onChange` out. */
/** `bg` = the surface it sits on (sheet surface by default), so scrolling rows fade into it. */
export function AvatarCreator({ value, onChange, bg }: { value: AvatarSpec; onChange: (v: AvatarSpec) => void; bg?: string }) {
  const t = useT();
  const { wide } = useLayout();
  const { c } = useTheme();
  const [tab, setTab] = useState<Tab>('hair');
  const reduce = useReducedMotion();
  const pop = useSharedValue(1);
  const spin = useSharedValue(0);
  const previewStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const diceStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  const set = (patch: Partial<AvatarSpec>) => onChange({ ...value, ...patch });
  const randomize = () => {
    onChange(randomAvatar());
    if (reduce) return;
    pop.value = withSequence(withTiming(0.86, { duration: 90 }), withSpring(1, { damping: 7, stiffness: 240 }));
    spin.value = 0;
    spin.value = withTiming(360, { duration: 450, easing: Easing.out(Easing.cubic) });
  };

  const tabLabels: Record<Tab, string> = {
    hair: t('avatar.tab.hair'),
    face: t('avatar.tab.face'),
    glasses: t('avatar.tab.glasses'),
    outfit: t('avatar.tab.outfit'),
    extras: t('avatar.tab.extras'),
    background: t('avatar.tab.background'),
  };
  const size = wide ? 176 : 160;

  const tiles = (key: AvatarKey, view: CharacterView) => (
    <Row key={key} bg={bg}>
      {Array.from({ length: COUNTS[key] }, (_, i) => (
        <Tile key={i} selected={value[key] === i} label={t('avatar.optionN', { n: i + 1 })} onPress={() => set({ [key]: i })}>
          <Character spec={{ ...value, [key]: i }} size={TILE - 6} view={view} />
        </Tile>
      ))}
    </Row>
  );
  const swatches = (key: AvatarKey, colors: string[]) => (
    <Row key={key} bg={bg}>
      {colors.map((color, i) => (
        <Swatch key={i} color={color} selected={value[key] === i} label={t('avatar.colorN', { n: i + 1 })} onPress={() => set({ [key]: i })} />
      ))}
    </Row>
  );
  const labeled = (label: string, node: ReactNode) => (
    <View style={{ gap: space.xs }}>
      <Text variant="label" color={c.muted}>
        {label}
      </Text>
      {node}
    </View>
  );

  const panels: Record<Tab, ReactNode> = {
    hair: (
      <>
        {labeled(t('avatar.row.style'), tiles('hair', 'hair'))}
        {labeled(t('avatar.row.color'), swatches('hairColor', HAIR_COLORS))}
      </>
    ),
    face: (
      <>
        {labeled(t('avatar.row.expression'), tiles('eyes', 'face'))}
        {labeled(t('avatar.row.skin'), swatches('skin', SKINS))}
        {labeled(t('avatar.row.shape'), tiles('face', 'face'))}
      </>
    ),
    glasses: labeled(t('avatar.row.style'), tiles('glasses', 'face')),
    outfit: (
      <>
        {labeled(t('avatar.row.style'), tiles('outfit', 'body'))}
        {labeled(t('avatar.row.color'), swatches('outfitColor', OUTFIT_COLORS))}
      </>
    ),
    extras: (
      <>
        {labeled(t('avatar.row.style'), tiles('accessory', 'hair'))}
        {COLORED_ACCESSORY.has(value.accessory) ? labeled(t('avatar.row.color'), swatches('accessoryColor', OUTFIT_COLORS)) : null}
      </>
    ),
    background: (
      <>
        {labeled(t('avatar.row.color'), swatches('bg', BG_COLORS))}
        {labeled(t('avatar.row.pattern'), tiles('pattern', 'full'))}
      </>
    ),
  };

  return (
    <View style={{ gap: space.lg }}>
      <View style={{ alignItems: 'center', gap: space.md }}>
        <Animated.View accessibilityRole="image" accessibilityLabel={t('avatar.preview')} style={[{ width: size, height: size, borderRadius: size / 2, overflow: 'hidden' }, previewStyle]}>
          <Character spec={value} size={size} />
        </Animated.View>
        <RandomizeButton label={t('avatar.randomize')} onPress={randomize} diceStyle={diceStyle} />
      </View>
      <Row bg={bg}>
        {TABS.map((id) => (
          <Chip key={id} label={tabLabels[id]} selected={tab === id} onPress={() => setTab(id)} />
        ))}
      </Row>
      <View style={{ gap: space.lg }}>{panels[tab]}</View>
    </View>
  );
}

/** Phones scroll rows sideways (thumb-friendly); wide layouts wrap them. */
function Row({ children, bg }: { children: ReactNode; bg?: string }) {
  const { wide } = useLayout();
  if (wide) return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>;
  return <ChipRow bg={bg}>{children}</ChipRow>;
}

function Tile({ selected, label, onPress, children }: { selected: boolean; label: string; onPress: () => void; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={{ width: TILE, height: TILE, borderRadius: radius.lg, borderWidth: 3, borderColor: selected ? c.accent : 'transparent', backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      {children}
    </PressableScale>
  );
}

function Swatch({ color, selected, label, onPress }: { color: string; selected: boolean; label: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <PressableScale accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: color, borderWidth: 3, borderColor: selected ? c.accent : c.border }} />
    </PressableScale>
  );
}

function RandomizeButton({ label, onPress, diceStyle }: { label: string; onPress: () => void; diceStyle: object }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 48, paddingHorizontal: space.xl, borderRadius: radius.pill, backgroundColor: pressed ? c.accentSoft : c.surfaceAlt })}>
      <Animated.View style={diceStyle}>
        <Dice size={24} color={c.accent} />
      </Animated.View>
      <Text variant="bodyStrong" color={c.accent}>
        {label}
      </Text>
    </PressableScale>
  );
}

/** Five-pip die (Feather has no dice icon). */
function Dice({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Rect x={2.5} y={2.5} width={19} height={19} rx={5.5} fill="none" stroke={color} strokeWidth={2} />
      {[[8, 8], [16, 8], [12, 12], [8, 16], [16, 16]].map(([x, y]) => <Circle key={`${x}${y}`} cx={x} cy={y} r={1.5} fill={color} />)}
    </Svg>
  );
}
