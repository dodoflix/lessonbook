/**
 * Shared UI primitives. Every screen builds from these so the app stays visually one piece.
 * Icons: Feather everywhere except iOS, where `Icon` renders the matching SF Symbol (see symbols.ts).
 */
import Feather from '@expo/vector-icons/Feather';
import { LinearGradient } from 'expo-linear-gradient';
import { Children, type ComponentProps, createContext, type ReactNode, use, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  type PressableProps,
  ScrollView,
  type StyleProp,
  StyleSheet,
  Text as RNText,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type TextProps,
  TextInput,
  type TextInputProps,
  Switch,
  View,
  type ViewStyle,
} from 'react-native';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';

export { Avatar } from './Avatar';
export { Capped } from './Capped';
export { DateField, TimeField } from './DateTime';
export { MultiSelect, Picker, Select } from './Select';
export type { SelectOption, SelectSection } from './Select';

import { ease, easeIn, haptic, PressableScale, type PressState, Reveal } from './motion';
import { NativeSegmented, SymbolIcon } from './native';
import { SF_SYMBOLS } from './symbols';
import { MAX_READABLE, radius, type SectionKey, SectionProvider, space, type, type TypeVariant, useLayout, useTheme } from './theme';

const IOS = Platform.OS === 'ios';

export { Reveal } from './motion';
export type { PressState } from './motion';

export type IconName = ComponentProps<typeof Feather>['name'];

/** `label` makes the icon meaningful to VoiceOver; without it the icon is decorative (its button carries the label). */
export function Icon({ name, size = 20, color, label }: { name: IconName; size?: number; color?: string; label?: string }) {
  const { c } = useTheme();
  const sf = SF_SYMBOLS[name];
  if (SymbolIcon && sf) return <SymbolIcon name={sf} size={size} color={color ?? c.text} label={label} />;
  return <Feather name={name} size={size} color={color ?? c.text} accessibilityLabel={label} />;
}

/** Dynamic Type stays on; the cap keeps tight UI (chips, tab-sized captions, titles) from breaking at the largest sizes. */
const MAX_SCALE: Record<TypeVariant, number> = { display: 1.3, title: 1.3, heading: 1.5, body: 1.8, bodyStrong: 1.8, label: 1.4, small: 1.6, caption: 1.3, number: 1.8 };

export function Text({
  variant = 'body',
  color,
  tabular,
  style,
  ...rest
}: TextProps & { variant?: TypeVariant; color?: string; tabular?: boolean }) {
  const { c } = useTheme();
  return (
    <RNText
      maxFontSizeMultiplier={IOS ? MAX_SCALE[variant] : undefined}
      {...rest}
      style={[type[variant], { color: color ?? c.text }, tabular && type.number, style]}
    />
  );
}

export function Money({ cents, currency, ...rest }: { cents: number; currency: string } & Omit<ComponentProps<typeof Text>, 'children'>) {
  const f = useFormat();
  return (
    <Text tabular {...rest}>
      {f.money(cents, currency)}
    </Text>
  );
}

/** Height of the phone bottom tab bar, provided by the tabs layout (0 elsewhere). */
export const TabBarInset = createContext(0);

/** Soft section-colored glow behind a page header: a playful color cue that stays out of the way. */
export function HeaderGlow({ section }: { section: SectionKey }) {
  const { sections, dark } = useTheme();
  const h = sections[section];
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <View style={{ position: 'absolute', top: -150, right: -90, width: 340, height: 340, borderRadius: 170, backgroundColor: h.bg, opacity: dark ? 0.28 : 0.6 }} />
      <View style={{ position: 'absolute', top: 40, right: 120, width: 44, height: 44, borderRadius: 22, backgroundColor: h.bg, opacity: 0.7 }} />
    </View>
  );
}

/** Rounded tile with an icon in a section hue (or the brand accent). */
export function IconBadge({ icon, tint, size = 40 }: { icon: IconName; tint?: SectionKey; size?: number }) {
  const { c, sections } = useTheme();
  const h = tint ? sections[tint] : { bg: c.accentSoft, fg: c.accent };
  return (
    <View style={{ width: size, height: size, borderRadius: size * (IOS ? 0.24 : 0.36), backgroundColor: h.bg, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={icon} size={size * 0.5} color={h.fg} />
    </View>
  );
}

/**
 * iOS draws content edge to edge: once a screen scrolls under the status bar, fade it out so the clock stays legible.
 * Spread `scrollProps` on the ScrollView and render `scrim` inside its (non-scrolling) parent.
 */
export function useStatusFade() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const [scrolled, setScrolled] = useState(false);
  return {
    scrollProps: IOS ? { onScroll: (e: NativeSyntheticEvent<NativeScrollEvent>) => setScrolled(e.nativeEvent.contentOffset.y > 8), scrollEventThrottle: 32 } : {},
    scrim:
      IOS && scrolled && insets.top > 0 ? (
        <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(150)} pointerEvents="none" style={[StyleSheet.absoluteFill, { bottom: undefined, height: insets.top + 12 }]}>
          <LinearGradient colors={[c.bg, c.bg, `${c.bg}00`]} locations={[0, 0.75, 1]} style={StyleSheet.absoluteFill} />
        </Animated.View>
      ) : null,
  };
}

/**
 * Page scaffold: safe-area aware, scrolls, centers content to a readable width on wide screens.
 * `title` renders the display heading; `actions` sit at its right; `section` adds that section's color cue.
 */
export function Screen({
  title,
  subtitle,
  actions,
  children,
  scroll = true,
  padded = true,
  section,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
  section?: SectionKey;
}) {
  const { c, sections } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = use(TabBarInset);
  const { wide } = useLayout();
  const fade = useStatusFade();
  const body = (
    <View style={[{ width: '100%', maxWidth: MAX_READABLE + space.xxl * 2, alignSelf: 'center' }, padded && { paddingHorizontal: wide ? space.xxl : space.lg }]}>
      {title ? (
        <View style={[styles.header, { paddingTop: (wide ? space.xxl : space.lg) + (wide ? 0 : insets.top) }]}>
          <View style={{ flex: 1 }}>
            <Text variant={wide || IOS ? 'display' : 'title'} accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="small" color={section ? sections[section].fg : c.muted} style={{ marginTop: 2 }}>
                {subtitle}
              </Text>
            ) : null}
          </View>
          {actions ? <View style={styles.row}>{actions}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
  const page = (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      {section ? <HeaderGlow section={section} /> : null}
      {scroll ? (
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={{ paddingBottom: space.xxxl + bottomInset + insets.bottom }}
          {...fade.scrollProps}
          keyboardShouldPersistTaps="handled">
          {body}
        </ScrollView>
      ) : (
        body
      )}
      {fade.scrim}
    </View>
  );
  return section ? <SectionProvider section={section}>{page}</SectionProvider> : page;
}

/** Titled group of content. Space above > space below the heading. */
export function Section({
  title,
  action,
  children,
  style,
  icon,
  tint,
}: {
  title?: string;
  action?: ReactNode;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Optional badge before the title, in the section's hue. */
  icon?: IconName;
  tint?: SectionKey;
}) {
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      {title || action ? (
        <View style={[styles.row, { justifyContent: 'space-between', marginBottom: space.sm, minHeight: 32 }]}>
          {title ? (
            <View style={[styles.row, { flex: 1, minWidth: 0 }]}>
              {icon ? <IconBadge icon={icon} tint={tint} size={28} /> : null}
              <Text variant="heading" numberOfLines={1} style={{ flexShrink: 1 }}>
                {title}
              </Text>
            </View>
          ) : (
            <View />
          )}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A single soft card. Do not nest cards. On iOS it is an inset-grouped list surface: flat, 10pt radius, no border. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { c, shadows } = useTheme();
  return (
    <View
      style={[
        { backgroundColor: c.surface, borderRadius: IOS ? radius.sm : radius.lg },
        !IOS && { borderWidth: StyleSheet.hairlineWidth, borderColor: c.border },
        shadows.card,
        padded && { padding: space.lg },
        style,
      ]}>
      {children}
    </View>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'ghost' | 'danger';

export function Button({
  label,
  icon,
  kind = 'secondary',
  size = 'md',
  loading,
  disabled,
  style,
  onPress,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  kind?: ButtonKind;
  size?: 'md' | 'lg';
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c, shadows } = useTheme();
  const bg = { primary: c.accent, secondary: c.surfaceAlt, ghost: 'transparent', danger: c.dangerSoft }[kind];
  const fg = { primary: c.accentText, secondary: c.text, ghost: c.accent, danger: c.danger }[kind];
  const off = disabled || loading;
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      {...rest}
      onPress={(e) => {
        if (kind === 'primary') haptic();
        onPress?.(e);
      }}
      style={({ hovered }) => [
        styles.button,
        { backgroundColor: bg, minHeight: size === 'lg' ? 54 : 44, paddingHorizontal: size === 'lg' ? space.xl : space.lg },
        kind === 'primary' && !off && shadows.card,
        kind === 'ghost' && hovered && { backgroundColor: c.accentSoft },
        kind !== 'ghost' && hovered && !off && { opacity: 0.92 },
        off && { opacity: 0.45 },
        style,
      ]}>
      {loading ? (
        <View style={{ width: 18, height: 18, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator size="small" color={fg} />
        </View>
      ) : icon ? (
        <Icon name={icon} size={18} color={fg} />
      ) : null}
      <Text variant={size === 'lg' ? 'bodyStrong' : 'label'} color={fg}>
        {label}
      </Text>
    </PressableScale>
  );
}

export function IconButton({
  icon,
  label,
  color,
  size = 20,
  style,
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & { icon: IconName; label: string; color?: string; size?: number; style?: StyleProp<ViewStyle> }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      scaleTo={0.88}
      {...rest}
      style={({ hovered, pressed }) => [styles.iconButton, (hovered || pressed) && { backgroundColor: c.surfaceAlt }, style]}>
      <Icon name={icon} size={size} color={color ?? c.muted} />
    </PressableScale>
  );
}

/** Selectable pill. Use for durations, statuses, filters. */
export function Chip({ label, selected, onPress, icon, color, a11y }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; color?: string; a11y?: string }) {
  const { c } = useTheme();
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      scaleTo={0.93}
      style={({ hovered }) => [
        styles.chip,
        { backgroundColor: selected ? c.accentSoft : c.surfaceAlt, borderColor: selected ? c.accent : 'transparent' },
        hovered && !selected && { borderColor: c.borderStrong },
      ]}>
      {icon ? <Icon name={icon} size={15} color={selected ? c.accent : (color ?? c.muted)} /> : null}
      {label ? (
        <Text variant="label" tabular color={selected ? c.accent : (color ?? c.text)}>
          {label}
        </Text>
      ) : null}
    </PressableScale>
  );
}

/** Suggestions in one line that scrolls sideways instead of wrapping into a wall; the edge fades where more chips hide. `bg` = the surface behind it. */
export function ChipRow({ children, bg }: { children: ReactNode; bg?: string }) {
  const { c } = useTheme();
  const base = bg ?? c.surface;
  const [m, setM] = useState({ x: 0, w: 0, vw: 0 }); // scroll offset, content width, viewport width
  const fade = (side: 'left' | 'right') => (
    <LinearGradient
      pointerEvents="none"
      colors={side === 'left' ? [base, `${base}00`] : [`${base}00`, base]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 0 }}
      style={{ position: 'absolute', top: 0, bottom: 0, [side]: 0, width: 28 }}
    />
  );
  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => setM((s) => ({ ...s, x: e.nativeEvent.contentOffset.x }))}
        onContentSizeChange={(w) => setM((s) => ({ ...s, w }))}
        onLayout={(e) => setM((s) => ({ ...s, vw: e.nativeEvent.layout.width }))}
        contentContainerStyle={{ gap: space.sm }}>
        {children}
      </ScrollView>
      {m.x > 1 ? fade('left') : null}
      {m.w - m.vw - m.x > 1 ? fade('right') : null}
    </View>
  );
}

/** A few equal choices as a tidy grid (`columns` per row, two by default), instead of chips wrapping into a ragged last line. */
export function ChipGrid({ children, columns = 2 }: { children: ReactNode; columns?: number }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
      {Children.map(children, (child) => (
        <View style={{ flexBasis: `${Math.floor(100 / columns) - 5}%`, flexGrow: 1 }}>{child}</View>
      ))}
    </View>
  );
}

type SegmentedProps<T extends string> = { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void };

/** One-of choice: UISegmentedControl on iOS (filled with the section accent), the sliding-thumb control elsewhere. */
export function Segmented<T extends string>(props: SegmentedProps<T>) {
  const { c, dark, section } = useTheme();
  if (!NativeSegmented) return <JsSegmented {...props} />;
  const { value, options, onChange } = props;
  return (
    <NativeSegmented
      labels={options.map((o) => o.label)}
      index={Math.max(0, options.findIndex((o) => o.value === value))}
      onSelect={(i) => onChange(options[i].value)}
      tint={section ? c.accent : c.surface}
      textColor={c.text}
      activeTextColor={section ? c.accentText : c.text}
      dark={dark}
    />
  );
}

/** Boolean setting: a native switch (UISwitch / Material) with its label. Use instead of a chip for on/off. */
export function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const { c } = useTheme();
  return (
    <View style={styles.toggle}>
      <Text variant="bodyStrong" style={{ flexShrink: 1 }}>
        {label}
      </Text>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onChange}
        trackColor={{ false: c.borderStrong, true: c.accent }}
        thumbColor={IOS ? undefined : value ? c.accentText : c.faint}
        // react-native-web colors the "on" thumb through this untyped prop.
        {...(Platform.OS === 'web' ? ({ activeThumbColor: c.accentText } as object) : null)}
      />
    </View>
  );
}

/**
 * One-of segmented control with a sliding thumb. Segments are equal-width flex children and the thumb is
 * sized and placed in percentages of the same track, so nothing is measured and nothing shifts: the
 * thumb is correct on the first frame and only its transform animates. Padding is equal on all sides.
 */
function JsSegmented<T extends string>({ value, options, onChange }: SegmentedProps<T>) {
  const { c, shadows, dark } = useTheme();
  const reduced = useReducedMotion();
  const n = options.length;
  const index = Math.max(0, options.findIndex((o) => o.value === value));
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = reduced ? index : withTiming(index, { duration: 240, easing: ease });
  }, [index, reduced, x]);
  // transform, not `left`: the thumb is moved by the compositor and never triggers layout.
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: `${x.value * 100}%` }] }));
  return (
    <View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: c.surfaceAlt }]}>
      <View style={styles.segTrack}>
        <Animated.View pointerEvents="none" style={[styles.thumb, shadows.card, { width: `${100 / n}%`, backgroundColor: dark ? c.borderStrong : c.surface }, thumb]} />
        {options.map((o) => {
          const on = o.value === value;
          return (
            <Pressable key={o.value} accessibilityRole="tab" accessibilityState={{ selected: on }} onPress={() => onChange(o.value)} style={styles.segment}>
              <Text variant="label" color={on ? c.text : c.muted}>
                {o.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Labeled text input. */
export function Field({ label, hint, error, style, onFocus, onBlur, ...rest }: TextInputProps & { label?: string; hint?: string; error?: string }) {
  const { c } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text variant="label" color={c.muted}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={c.faint}
        selectionColor={c.accent}
        cursorColor={c.accent}
        accessibilityLabel={label}
        {...rest}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        style={[
          type.body,
          styles.input,
          IOS && { borderRadius: radius.sm },
          { color: c.text, backgroundColor: focused ? c.surface : c.surfaceAlt, borderColor: error ? c.danger : focused ? c.accent : 'transparent' },
          rest.multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: space.md },
          style,
        ]}
      />
      {error ? <Text variant="small" color={c.danger}>{error}</Text> : hint ? <Text variant="small" color={c.muted}>{hint}</Text> : null}
    </View>
  );
}

/**
 * Tappable list row: leading element, title + subtitle, trailing element.
 * Pass `index` inside lists to ease rows in (staggered) and animate layout shifts.
 */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  selected,
  chevron,
  index,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  chevron?: boolean;
  index?: number;
}) {
  const { c } = useTheme();
  const row = (
    <PressableScale
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: !!selected }}
      disabled={!onPress}
      onPress={onPress}
      scaleTo={0.985}
      style={({ pressed, hovered }) => [styles.listRow, IOS && styles.listRowIos, selected && { backgroundColor: c.accentSoft }, !selected && (hovered || pressed) && { backgroundColor: c.surfaceAlt }]}>
      {leading}
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        {subtitle ? (
          <Text variant="small" color={c.muted} numberOfLines={1}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {trailing}
      {chevron ? <Icon name="chevron-right" size={IOS ? 14 : 18} color={c.faint} /> : null}
    </PressableScale>
  );
  return index === undefined ? row : <Reveal index={index}>{row}</Reveal>;
}

/** Friendly empty state that names the next action; the icon sits in a playful section-colored blob. */
export function EmptyState({ icon, title, body, action, tint }: { icon: IconName; title: string; body?: string; action?: ReactNode; tint?: SectionKey }) {
  const { c, sections } = useTheme();
  const reduced = useReducedMotion();
  const h = tint ? sections[tint] : { bg: c.accentSoft, fg: c.accent, solid: c.accent };
  const pop = useSharedValue(reduced ? 1 : 0.7);
  const fade = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    pop.value = withSpring(1, { damping: 11, stiffness: 160, mass: 0.7 });
    fade.value = withTiming(1, { duration: 220, easing: ease });
  }, [reduced, pop, fade]);
  const blob = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));
  const wrap = useAnimatedStyle(() => ({ opacity: fade.value }));
  return (
    <Animated.View style={[styles.empty, wrap]}>
      <Animated.View style={[styles.emptyArt, blob]}>
        <View style={[styles.emptyBlob, { backgroundColor: h.bg }]}>
          <Icon name={icon} size={38} color={h.fg} />
        </View>
        <View style={{ position: 'absolute', top: 6, right: 4, width: 16, height: 16, borderRadius: 8, backgroundColor: h.solid }} />
        <View style={{ position: 'absolute', bottom: 10, left: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: c.sun }} />
        <View style={{ position: 'absolute', top: 24, left: -6, width: 7, height: 7, borderRadius: 4, backgroundColor: h.solid, opacity: 0.6 }} />
      </Animated.View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body ? (
        <Text color={c.muted} style={{ textAlign: 'center', maxWidth: 360 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </Animated.View>
  );
}

/** Hairline separator. On iOS it sits flush between rows and starts at `inset` (past the leading icon, like a grouped list). */
export function Divider({ inset = space.md }: { inset?: number }) {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: IOS ? 0 : space.xs, marginLeft: inset, marginRight: space.md }} />;
}

export function Loading() {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxl, backgroundColor: c.bg }}>
      <ActivityIndicator color={c.accent} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, paddingBottom: space.sm },
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, borderRadius: radius.pill },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 38, paddingHorizontal: 16, borderRadius: radius.pill, borderWidth: 1.5 },
  segmented: { padding: 4, borderRadius: radius.pill },
  segTrack: { flexDirection: 'row', position: 'relative' },
  thumb: { position: 'absolute', top: 0, bottom: 0, left: 0, borderRadius: radius.pill },
  segment: { flex: 1, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: space.md },
  input: { minHeight: 48, borderRadius: radius.md, paddingHorizontal: space.lg, borderWidth: 2 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 60, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md },
  listRowIos: { minHeight: 52, borderRadius: radius.sm },
  toggle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md, minHeight: 44 },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxxl, paddingHorizontal: space.xl },
  emptyArt: { width: 108, height: 108, alignItems: 'center', justifyContent: 'center', marginBottom: space.sm },
  emptyBlob: { width: 96, height: 96, borderRadius: 36, alignItems: 'center', justifyContent: 'center' },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm, minHeight: 60 },
  backdropWrap: { flex: 1, alignItems: 'center' },
});

const STABLE_MAX = 800;

/**
 * Container for every modal route (log, forms, payment…). Pair with the `sheet` presentation in
 * app/_layout.tsx: iOS shows a native form sheet; web/Android get an animated backdrop with a bottom sheet
 * on phones (slides up) and a centered card on wide screens (scales in). Esc closes, Ctrl/⌘+Enter submits (web).
 * Closing through the header/backdrop/Esc plays a short exit before navigating away.
 */
export function Sheet({
  title,
  onClose,
  primary,
  children,
  width = 560,
  stable,
}: {
  title: string;
  onClose: () => void;
  /** Main action in the header, e.g. { label: 'Save', onPress: save }. */
  primary?: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean };
  children: ReactNode;
  width?: number;
  /** Tall (capped) minimum height, so the sheet's edge never jumps as fields appear (forms that grow). */
  stable?: boolean;
}) {
  const { c, shadows } = useTheme();
  const t = useT();
  const { wide, height } = useLayout();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const native = Platform.OS === 'ios';
  const p = useSharedValue(native ? 1 : 0);
  const closing = useRef(false);

  useEffect(() => {
    if (!native) p.value = withTiming(1, { duration: reduced ? 150 : 300, easing: ease });
  }, [native, reduced, p]);

  const close = () => {
    if (native || closing.current) return onClose();
    closing.current = true;
    p.value = withTiming(0, { duration: 170, easing: easeIn });
    setTimeout(onClose, 170);
  };

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && primary && !primary.disabled) primary.onPress();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const backdrop = useAnimatedStyle(() => ({ opacity: p.value }));
  const panelAnim = useAnimatedStyle(() =>
    reduced
      ? { opacity: p.value }
      : wide
        ? { opacity: p.value, transform: [{ scale: 0.95 + 0.05 * p.value }, { translateY: (1 - p.value) * 16 }] }
        : { transform: [{ translateY: (1 - p.value) * height }] },
  );

  const panelStyle = native
    ? { flex: 1 }
    : wide
      ? { width: '100%' as const, maxWidth: width, maxHeight: '88%' as const, borderRadius: radius.xl, ...shadows.float }
      : { width: '100%' as const, maxHeight: '94%' as const, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, ...shadows.float };
  // Fixed share of the screen (capped on tall displays): a form growing inside never moves the top edge.
  const minHeight = stable && !native ? Math.min(height * (wide ? 0.88 : 0.94), STABLE_MAX) : undefined;

  const panel = (
    <Animated.View style={[{ backgroundColor: c.surface, overflow: 'hidden', minHeight }, panelStyle, native ? null : panelAnim]}>
      <View style={styles.sheetHeader}>
        <IconButton icon="x" label={t('common.actions.close')} onPress={close} />
        <Text variant="heading" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </Text>
        {primary ? (
          <Button kind="primary" label={primary.label} onPress={primary.onPress} disabled={primary.disabled} loading={primary.loading} style={{ minHeight: 40 }} />
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg, paddingTop: space.sm, paddingBottom: space.xl + (wide ? 0 : insets.bottom), gap: space.lg }}>
        {children}
      </ScrollView>
    </Animated.View>
  );
  if (native) return panel;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? undefined : 'padding'} style={[styles.backdropWrap, { justifyContent: wide ? 'center' : 'flex-end' }]}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }, backdrop]}>
        <Pressable accessibilityLabel={t('common.actions.close')} onPress={close} style={StyleSheet.absoluteFill} />
      </Animated.View>
      {panel}
    </KeyboardAvoidingView>
  );
}
