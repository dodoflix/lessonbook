/**
 * Shared UI primitives. Every screen builds from these so the app stays visually one piece.
 * Icons: Feather only (one stroke weight).
 */
import Feather from '@expo/vector-icons/Feather';
import { type ComponentProps, createContext, type ReactNode, use, useEffect } from 'react';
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
  type TextProps,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatMoney } from '@/domain/money';

import { MAX_READABLE, radius, space, type, type TypeVariant, useLayout, useTheme } from './theme';

export type IconName = ComponentProps<typeof Feather>['name'];

/** Web pressables report hover/focus; native ignores them. */
export type PressState = { pressed: boolean; hovered?: boolean; focused?: boolean };

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { c } = useTheme();
  return <Feather name={name} size={size} color={color ?? c.text} />;
}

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
      {...rest}
      style={[type[variant], { color: color ?? c.text }, tabular && type.number, style]}
    />
  );
}

export function Money({ cents, currency, ...rest }: { cents: number; currency: string } & Omit<ComponentProps<typeof Text>, 'children'>) {
  return (
    <Text tabular {...rest}>
      {formatMoney(cents, currency)}
    </Text>
  );
}

/** Height of the phone bottom tab bar, provided by the tabs layout (0 elsewhere). */
export const TabBarInset = createContext(0);

/**
 * Page scaffold: safe-area aware, scrolls, centers content to a readable width on wide screens.
 * `title` renders the serif page heading; `actions` sit at its right.
 */
export function Screen({
  title,
  subtitle,
  actions,
  children,
  scroll = true,
  padded = true,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  padded?: boolean;
}) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const bottomInset = use(TabBarInset);
  const { wide } = useLayout();
  const body = (
    <View style={[{ width: '100%', maxWidth: MAX_READABLE + space.xxl * 2, alignSelf: 'center' }, padded && { paddingHorizontal: wide ? space.xxl : space.lg }]}>
      {title ? (
        <View style={[styles.header, { paddingTop: (wide ? space.xxl : space.lg) + (wide ? 0 : insets.top) }]}>
          <View style={{ flex: 1 }}>
            <Text variant={wide ? 'display' : 'title'} accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? (
              <Text variant="small" color={c.muted} style={{ marginTop: 2 }}>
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
  if (!scroll) return <View style={{ flex: 1, backgroundColor: c.bg }}>{body}</View>;
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.bg }}
      contentContainerStyle={{ paddingBottom: space.xxxl + bottomInset + insets.bottom }}
      keyboardShouldPersistTaps="handled">
      {body}
    </ScrollView>
  );
}

/** Titled group of content. Space above > space below the heading. */
export function Section({ title, action, children, style }: { title?: string; action?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginTop: space.xl }, style]}>
      {title || action ? (
        <View style={[styles.row, { justifyContent: 'space-between', marginBottom: space.sm, minHeight: 28 }]}>
          {title ? <Text variant="heading">{title}</Text> : <View />}
          {action}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** A single paper sheet. Do not nest cards. */
export function Card({ children, style, padded = true }: { children: ReactNode; style?: StyleProp<ViewStyle>; padded?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={[{ backgroundColor: c.surface, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.border }, padded && { padding: space.lg }, style]}>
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
  ...rest
}: Omit<PressableProps, 'style' | 'children'> & {
  label: string;
  icon?: IconName;
  kind?: ButtonKind;
  size?: 'md' | 'lg';
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useTheme();
  const bg = { primary: c.accent, secondary: c.surfaceAlt, ghost: 'transparent', danger: c.dangerSoft }[kind];
  const fg = { primary: c.accentText, secondary: c.text, ghost: c.accent, danger: c.danger }[kind];
  const off = disabled || loading;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      {...rest}
      style={(s) => {
        const { pressed, hovered, focused } = s as PressState;
        return [
          styles.button,
          { backgroundColor: bg, minHeight: size === 'lg' ? 52 : 44, paddingHorizontal: size === 'lg' ? space.xl : space.lg },
          hovered && !off && { opacity: 0.92 },
          pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
          focused && { outlineColor: c.accent, outlineWidth: 2, outlineStyle: 'solid', outlineOffset: 2 } as ViewStyle,
          off && { opacity: 0.45 },
          style,
        ];
      }}>
      {loading ? <ActivityIndicator color={fg} /> : icon ? <Icon name={icon} size={18} color={fg} /> : null}
      <Text variant={size === 'lg' ? 'bodyStrong' : 'label'} color={fg}>
        {label}
      </Text>
    </Pressable>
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
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      {...rest}
      style={(s) => {
        const { pressed, hovered } = s as PressState;
        return [styles.iconButton, (hovered || pressed) && { backgroundColor: c.surfaceAlt }, pressed && { opacity: 0.7 }, style];
      }}>
      <Icon name={icon} size={size} color={color ?? c.muted} />
    </Pressable>
  );
}

/** Selectable pill. Use for durations, statuses, filters. */
export function Chip({ label, selected, onPress, icon, color }: { label: string; selected?: boolean; onPress?: () => void; icon?: IconName; color?: string }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!selected }}
      onPress={onPress}
      style={(s) => {
        const { pressed, hovered } = s as PressState;
        return [
          styles.chip,
          { backgroundColor: selected ? c.accentSoft : c.surfaceAlt, borderColor: selected ? c.accent : 'transparent' },
          hovered && !selected && { borderColor: c.borderStrong },
          pressed && { opacity: 0.75 },
        ];
      }}>
      {icon ? <Icon name={icon} size={15} color={selected ? c.accent : (color ?? c.muted)} /> : null}
      <Text variant="label" tabular color={selected ? c.accent : (color ?? c.text)}>
        {label}
      </Text>
    </Pressable>
  );
}

/** One-of segmented control. */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="tablist" style={[styles.segmented, { backgroundColor: c.surfaceAlt }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(o.value)}
            style={[styles.segment, on && { backgroundColor: c.surface, shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }]}>
            <Text variant="label" color={on ? c.text : c.muted}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Labeled text input. */
export function Field({ label, hint, error, style, ...rest }: TextInputProps & { label?: string; hint?: string; error?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      {label ? <Text variant="label" color={c.muted}>{label}</Text> : null}
      <TextInput
        placeholderTextColor={c.faint}
        selectionColor={c.accent}
        cursorColor={c.accent}
        accessibilityLabel={label}
        {...rest}
        style={[
          type.body,
          styles.input,
          { color: c.text, backgroundColor: c.surfaceAlt, borderColor: error ? c.danger : 'transparent' },
          rest.multiline && { minHeight: 88, textAlignVertical: 'top', paddingTop: space.md },
          style,
        ]}
      />
      {error ? <Text variant="small" color={c.danger}>{error}</Text> : hint ? <Text variant="small" color={c.muted}>{hint}</Text> : null}
    </View>
  );
}

/** Tappable list row: leading element, title + subtitle, trailing element. */
export function ListRow({
  title,
  subtitle,
  leading,
  trailing,
  onPress,
  selected,
  chevron,
}: {
  title: string;
  subtitle?: string;
  leading?: ReactNode;
  trailing?: ReactNode;
  onPress?: () => void;
  selected?: boolean;
  chevron?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityState={{ selected: !!selected }}
      disabled={!onPress}
      onPress={onPress}
      style={(s) => {
        const { pressed, hovered } = s as PressState;
        return [styles.listRow, selected && { backgroundColor: c.accentSoft }, !selected && (hovered || pressed) && { backgroundColor: c.surfaceAlt }];
      }}>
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
      {chevron ? <Icon name="chevron-right" size={18} color={c.faint} /> : null}
    </Pressable>
  );
}

/** Initials in the person's identity color. */
export function Avatar({ name, color = 0, size = 36, group }: { name: string; color?: number; size?: number; group?: boolean }) {
  const { palette } = useTheme();
  const p = palette[color % palette.length];
  const initials = name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?';
  return (
    <View style={{ width: size, height: size, borderRadius: group ? size * 0.3 : size / 2, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center' }}>
      {group ? <Icon name="users" size={size * 0.45} color={p.fg} /> : <Text style={{ fontSize: size * 0.4, fontWeight: '600', color: p.fg }}>{initials}</Text>}
    </View>
  );
}

/** Friendly empty state that names the next action. */
export function EmptyState({ icon, title, body, action }: { icon: IconName; title: string; body?: string; action?: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: c.surfaceAlt }]}>
        <Icon name={icon} size={24} color={c.muted} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </Text>
      {body ? (
        <Text color={c.muted} style={{ textAlign: 'center', maxWidth: 360 }}>
          {body}
        </Text>
      ) : null}
      {action ? <View style={{ marginTop: space.sm }}>{action}</View> : null}
    </View>
  );
}

export function Divider() {
  const { c } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: c.border, marginVertical: space.xs }} />;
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
  button: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm, borderRadius: radius.md },
  iconButton: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1.5 },
  segmented: { flexDirection: 'row', padding: 3, borderRadius: radius.md, gap: 2 },
  segment: { flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm, paddingHorizontal: space.md },
  input: { minHeight: 46, borderRadius: radius.md, paddingHorizontal: space.md, borderWidth: 1.5 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, paddingHorizontal: space.md, paddingVertical: space.sm, borderRadius: radius.md },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxxl, paddingHorizontal: space.xl },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.sm, paddingVertical: space.sm, borderBottomWidth: StyleSheet.hairlineWidth },
  backdropWrap: { flex: 1, alignItems: 'center' },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: space.xs },
});

/**
 * Container for every modal route (log, forms, payment…). Pair with the `sheet` presentation in
 * app/_layout.tsx: iOS shows a native form sheet; web/Android get a backdrop with a bottom sheet
 * on phones and a centered card on wide screens. Esc closes, Ctrl/⌘+Enter submits (web).
 */
export function Sheet({
  title,
  onClose,
  primary,
  children,
  width = 560,
}: {
  title: string;
  onClose: () => void;
  /** Main action in the header, e.g. { label: 'Save', onPress: save }. */
  primary?: { label: string; onPress: () => void; disabled?: boolean; loading?: boolean };
  children: ReactNode;
  width?: number;
}) {
  const { c } = useTheme();
  const { wide } = useLayout();
  const insets = useSafeAreaInsets();
  const native = Platform.OS === 'ios';

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && primary && !primary.disabled) primary.onPress();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, primary]);

  const panel = (
    <View
      style={[
        { backgroundColor: c.surface, overflow: 'hidden' },
        native
          ? { flex: 1 }
          : wide
            ? { width: '100%', maxWidth: width, maxHeight: '88%', borderRadius: radius.lg, shadowColor: c.shadow, shadowOpacity: 1, shadowRadius: 24, shadowOffset: { width: 0, height: 8 } }
            : { width: '100%', maxHeight: '94%', borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
      ]}>
      <View style={[styles.sheetHeader, { borderBottomColor: c.border }]}>
        <IconButton icon="x" label="Close" onPress={onClose} />
        <Text variant="heading" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </Text>
        {primary ? (
          <Button kind="primary" label={primary.label} onPress={primary.onPress} disabled={primary.disabled} loading={primary.loading} style={{ minHeight: 38 }} />
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ padding: space.lg, paddingBottom: space.xl + (wide ? 0 : insets.bottom), gap: space.lg }}>
        {children}
      </ScrollView>
    </View>
  );
  if (native) return panel;
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'android' ? undefined : 'padding'} style={[styles.backdropWrap, { justifyContent: wide ? 'center' : 'flex-end' }]}>
      <Pressable accessibilityLabel="Close" onPress={onClose} style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }]} />
      {panel}
    </KeyboardAvoidingView>
  );
}
