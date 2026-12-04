/**
 * Searchable picker for any option set that can grow: a field-like trigger that opens a panel
 * (bottom sheet on phones, centered card on wide screens) with search, a virtualized list,
 * optional sections and single or multiple selection. Desktop: type to filter, ↑/↓ + Enter pick, Esc closes.
 * It is an in-place Modal, so any screen (including sheets) can use it. Use `Chip`s only for small fixed sets.
 */
import { type ComponentRef, type ReactNode, useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, type TextInputProps, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useT } from '@/i18n';
import { fold } from '@/i18n/search';

import { Button, Field, Icon, IconButton, Text } from './kit';
import { canHover, ease, easeIn, PressableScale, type PressState } from './motion';
import { NativeMenu } from './native';
import { radius, space, type, useLayout, useTheme } from './theme';

const IOS = Platform.OS === 'ios';
/** iOS shows lists this short as a native menu; longer ones need search, so they open the sheet. */
const MENU_MAX = 8;

export interface SelectOption {
  value: string;
  label: string;
  subtitle?: string;
  /** Avatar, symbol… shown in rows and in the trigger when selected. */
  leading?: ReactNode;
  /** Extra searchable text. */
  keywords?: string;
}
export interface SelectSection {
  title?: string;
  options: SelectOption[];
}

const ROW_H = 56;
const HEAD_H = 36;

type Row = { key: string; h: number } & ({ kind: 'header'; title: string } | { kind: 'option'; option: SelectOption; index: number });

export interface PickerProps {
  open: boolean;
  onClose: () => void;
  title: string;
  sections: SelectSection[];
  selected: string[];
  multiple?: boolean;
  /** Single: called, then the panel closes. Multiple: toggle this value. */
  onSelect: (value: string) => void;
}

/** The picker panel alone, for custom triggers. */
export function Picker(props: PickerProps) {
  return props.open ? <Panel {...props} /> : null;
}

function Panel({ onClose, title, sections, selected, multiple, onSelect }: PickerProps) {
  const t = useT();
  const { c, shadows } = useTheme();
  const { wide, height } = useLayout();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  const closing = useRef(false);
  const list = useRef<FlatList<Row>>(null);
  const scrollY = useRef(0);
  const viewH = useRef(0);
  const [q, setQ] = useState('');

  const needle = fold(q.trim());
  const rows: Row[] = [];
  const flat: SelectOption[] = [];
  const rowOf: number[] = [];
  const seen = new Set<string>();
  sections.forEach((s, si) => {
    // Searching flattens the sections: no headers, each match once.
    if (!needle && s.title && s.options.length) rows.push({ key: `h${si}`, h: HEAD_H, kind: 'header', title: s.title });
    for (const o of s.options) {
      if (needle && (seen.has(o.value) || !fold(`${o.label} ${o.subtitle ?? ''} ${o.keywords ?? ''}`).includes(needle))) continue;
      seen.add(o.value);
      rowOf.push(rows.length);
      rows.push({
        key: `${si}:${o.value}`,
        h: ROW_H,
        kind: 'option',
        option: o,
        index: flat.length,
      });
      flat.push(o);
    }
  });
  const offsets: number[] = [];
  rows.reduce((y, r, i) => ((offsets[i] = y), y + r.h), 0);

  const [active, setActive] = useState(() =>
    Math.max(
      0,
      flat.findIndex((o) => selected.includes(o.value)),
    ),
  );
  const cur = Math.min(active, flat.length - 1);
  const startRow = !needle && cur > 0 ? rowOf[cur] : 0;

  const close = () => {
    if (closing.current) return;
    closing.current = true;
    // iOS: the native page sheet animates itself.
    if (IOS) return onClose();
    p.value = withTiming(0, { duration: reduced ? 100 : 170, easing: easeIn });
    setTimeout(onClose, reduced ? 100 : 170);
  };

  useEffect(() => {
    p.value = withTiming(1, { duration: reduced ? 150 : 280, easing: ease });
  }, [reduced, p]);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    // Capture phase: close only the picker, not the sheet underneath that also listens for Esc.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const pick = (o: SelectOption) => {
    onSelect(o.value);
    if (!multiple) close();
  };

  const reveal = (n: number) => {
    const r = rowOf[n];
    const top = offsets[r] - (rows[r - 1]?.kind === 'header' ? HEAD_H : 0);
    const bottom = offsets[r] + rows[r].h;
    if (top < scrollY.current) list.current?.scrollToOffset({ offset: top, animated: false });
    else if (bottom > scrollY.current + viewH.current)
      list.current?.scrollToOffset({
        offset: bottom - viewH.current,
        animated: false,
      });
  };

  const backdrop = useAnimatedStyle(() => ({ opacity: p.value }));
  const panelAnim = useAnimatedStyle(() =>
    reduced
      ? { opacity: p.value }
      : wide
        ? {
            opacity: p.value,
            transform: [{ scale: 0.95 + 0.05 * p.value }, { translateY: (1 - p.value) * 12 }],
          }
        : { transform: [{ translateY: (1 - p.value) * height }] },
  );
  const panelStyle = wide
    ? {
        width: '100%' as const,
        maxWidth: 460,
        height: Math.min(560, height * 0.86),
        borderRadius: radius.xl,
      }
    : {
        width: '100%' as const,
        height: height * 0.82,
        borderTopLeftRadius: radius.xl,
        borderTopRightRadius: radius.xl,
      };

  const search: TextInputProps = {
    // iPhone: the keyboard would hide half of the list; people tap the field when they want to search.
    autoFocus: !IOS || wide,
    value: q,
    onChangeText: (v) => {
      setQ(v);
      setActive(0);
    },
    placeholder: t('common.actions.search'),
    accessibilityLabel: t('common.actions.search'),
    autoCorrect: false,
    autoCapitalize: 'none',
    returnKeyType: 'search',
    blurOnSubmit: false,
    onKeyPress: (e) => {
      const k = e.nativeEvent.key;
      if ((k !== 'ArrowDown' && k !== 'ArrowUp') || !flat.length) return;
      e.preventDefault();
      const n = Math.min(flat.length - 1, Math.max(0, cur + (k === 'ArrowDown' ? 1 : -1)));
      setActive(n);
      reveal(n);
    },
    onSubmitEditing: () => flat[cur] && pick(flat[cur]),
  };

  const content = (
    <>
      <View style={styles.header}>
        <IconButton icon="x" label={t('common.actions.close')} onPress={close} />
        <Text variant="heading" numberOfLines={1} style={{ flex: 1, textAlign: 'center' }}>
          {title}
        </Text>
        {multiple ? <Button kind="primary" label={t('common.actions.done')} onPress={close} style={{ minHeight: 40 }} /> : <View style={{ width: 44 }} />}
      </View>
      <View style={{ paddingHorizontal: space.lg, paddingBottom: space.sm }}>{IOS ? <SearchBar {...search} /> : <Field {...search} />}</View>
      <FlatList
        ref={list}
        data={rows}
        extraData={[selected, cur]}
        keyExtractor={(r) => r.key}
        getItemLayout={(_, i) => ({
          length: rows[i].h,
          offset: offsets[i],
          index: i,
        })}
        initialScrollIndex={startRow}
        initialNumToRender={14}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        onScroll={(e) => (scrollY.current = e.nativeEvent.contentOffset.y)}
        onLayout={(e) => (viewH.current = e.nativeEvent.layout.height)}
        scrollEventThrottle={16}
        contentContainerStyle={{
          paddingHorizontal: IOS ? space.lg : space.sm,
          paddingBottom: space.lg + (wide ? 0 : insets.bottom),
        }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Icon name="search" size={28} color={c.faint} />
            <Text color={c.muted}>{t('ui.select.empty')}</Text>
          </View>
        }
        renderItem={({ item, index }) =>
          item.kind === 'header' ? (
            <View
              style={{
                height: HEAD_H,
                justifyContent: 'flex-end',
                paddingHorizontal: IOS ? space.lg : space.md,
                paddingBottom: space.xs,
              }}
            >
              <Text variant="label" color={c.muted}>
                {item.title}
              </Text>
            </View>
          ) : (
            <OptionRow
              option={item.option}
              on={selected.includes(item.option.value)}
              multiple={!!multiple}
              active={wide && item.index === cur}
              first={rows[index - 1]?.kind !== 'option'}
              last={rows[index + 1]?.kind !== 'option'}
              onPress={() => pick(item.option)}
            />
          )
        }
      />
    </>
  );

  // iOS: a native page sheet holding an inset-grouped list on the grouped background.
  if (IOS) {
    return (
      <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={close} onDismiss={onClose}>
        <View style={{ flex: 1, backgroundColor: c.bg }}>{content}</View>
      </Modal>
    );
  }

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.wrap, { justifyContent: wide ? 'center' : 'flex-end' }]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: c.overlay }, backdrop]}>
          <Pressable accessibilityLabel={t('common.actions.close')} onPress={close} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <Animated.View style={[{ backgroundColor: c.surface, overflow: 'hidden' }, shadows.float, panelStyle, panelAnim]}>{content}</Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** iOS search field: leading magnifier, clear button, secondary-fill rounded rectangle. */
function SearchBar(props: TextInputProps) {
  const { c } = useTheme();
  return (
    <View style={[styles.search, { backgroundColor: c.surfaceAlt }]}>
      <Icon name="search" size={16} color={c.faint} />
      <TextInput {...props} placeholderTextColor={c.faint} selectionColor={c.accent} clearButtonMode="while-editing" style={[type.body, { flex: 1, color: c.text, paddingVertical: 0 }]} />
    </View>
  );
}

function OptionRow({ option, on, multiple, active, first, last, onPress }: { option: SelectOption; on: boolean; multiple: boolean; active: boolean; first: boolean; last: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const label = (
    <View style={{ flex: 1, minWidth: 0 }}>
      <Text variant="bodyStrong" numberOfLines={1}>
        {option.label}
      </Text>
      {option.subtitle ? (
        <Text variant="small" color={c.muted} numberOfLines={1}>
          {option.subtitle}
        </Text>
      ) : null}
    </View>
  );
  const a11y = {
    accessibilityRole: multiple ? ('checkbox' as const) : ('radio' as const),
    accessibilityState: multiple ? { checked: on } : { selected: on },
    accessibilityLabel: option.subtitle ? `${option.label}, ${option.subtitle}` : option.label,
    onPress,
  };
  if (IOS) {
    // Inset-grouped row: checkmark for the selection (also for multiple), hairline inset past the leading element.
    return (
      <PressableScale
        {...a11y}
        scaleTo={1}
        style={({ pressed }) => [
          styles.rowIos,
          { backgroundColor: pressed ? c.surfaceAlt : c.surface },
          first && { borderTopLeftRadius: radius.sm, borderTopRightRadius: radius.sm },
          last && { borderBottomLeftRadius: radius.sm, borderBottomRightRadius: radius.sm },
        ]}>
        {option.leading}
        {label}
        {on ? <Icon name="check" size={18} color={c.accent} /> : null}
        {last ? null : <View pointerEvents="none" style={[styles.separator, { left: space.lg + (option.leading ? 52 : 0), backgroundColor: c.border }]} />}
      </PressableScale>
    );
  }
  return (
    <PressableScale
      {...a11y}
      scaleTo={0.985}
      style={({ pressed, hovered }) => [
        styles.row,
        {
          backgroundColor: on ? c.accentSoft : pressed || hovered || active ? c.surfaceAlt : 'transparent',
          borderColor: active ? c.accent : 'transparent',
        },
      ]}
    >
      {option.leading}
      {label}
      {multiple ? (
        <View
          style={[
            styles.box,
            {
              borderColor: on ? c.accent : c.borderStrong,
              backgroundColor: on ? c.accent : 'transparent',
            },
          ]}
        >
          {on ? <Icon name="check" size={15} color={c.accentText} /> : null}
        </View>
      ) : on ? (
        <Icon name="check" size={20} color={c.accent} />
      ) : null}
    </PressableScale>
  );
}

function Trigger({ label, text, subtitle, leading, open, onPress }: { label?: string; text: string; subtitle?: string; leading?: ReactNode; open: boolean; onPress: () => void }) {
  const { c } = useTheme();
  const ref = useRef<ComponentRef<typeof Pressable>>(null);
  const wasOpen = useRef(false);
  useEffect(() => {
    // Hand focus back to the trigger when the panel closes (keyboard users).
    if (wasOpen.current && !open && Platform.OS === 'web') (ref.current as unknown as HTMLElement | null)?.focus?.();
    wasOpen.current = open;
  }, [open]);
  return (
    <View style={{ gap: space.xs }}>
      {label ? (
        <Text variant="label" color={c.muted}>
          {label}
        </Text>
      ) : null}
      <Pressable
        ref={ref}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${text}` : text}
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        style={(st) => {
          const { pressed, hovered } = st as PressState;
          return [
            styles.trigger,
            {
              backgroundColor: c.surfaceAlt,
              borderColor: open ? c.accent : hovered && canHover() ? c.borderStrong : 'transparent',
            },
            pressed && { opacity: 0.75 },
          ];
        }}
      >
        {leading}
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {text}
          </Text>
          {subtitle ? (
            <Text variant="small" color={c.muted} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
        </View>
        <Icon name="chevron-down" size={18} color={c.faint} />
      </Pressable>
    </View>
  );
}

interface FieldProps {
  label?: string;
  /** Panel title; defaults to `label`. */
  title?: string;
  placeholder?: string;
  options?: SelectOption[];
  sections?: SelectSection[];
}
const toSections = ({ options, sections }: FieldProps) => sections ?? [{ options: options ?? [] }];
const EMPTY = '—';

/** Pick one. `value` null = nothing chosen yet. */
export function Select({ value, onChange, ...rest }: FieldProps & { value: string | null; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const sections = toSections(rest);
  const options = sections.flatMap((s) => s.options);
  const current = options.find((o) => o.value === value);
  if (NativeMenu && options.length <= MENU_MAX && sections.every((s) => !s.title) && options.every((o) => !o.leading && !o.subtitle)) {
    return <MenuRow label={rest.label} options={options} value={value} placeholder={rest.placeholder ?? EMPTY} onChange={onChange} />;
  }
  return (
    <>
      <Trigger label={rest.label} text={current?.label ?? rest.placeholder ?? EMPTY} subtitle={current?.subtitle} leading={current?.leading} open={open} onPress={() => setOpen(true)} />
      <Picker open={open} onClose={() => setOpen(false)} title={rest.title ?? rest.label ?? ''} sections={sections} selected={value === null ? [] : [value]} onSelect={onChange} />
    </>
  );
}

/** iOS: label on the left, the native SwiftUI menu picker (current choice + chevrons) on the right. */
function MenuRow({ label, options, value, placeholder, onChange }: { label?: string; options: SelectOption[]; value: string | null; placeholder: string; onChange: (value: string) => void }) {
  const { c } = useTheme();
  if (!NativeMenu) return null;
  return (
    <View style={[styles.menuRow, { backgroundColor: c.surfaceAlt }]}>
      {label ? (
        <Text variant="bodyStrong" style={{ flexShrink: 1 }}>
          {label}
        </Text>
      ) : null}
      <View style={{ flex: 1, alignItems: label ? 'flex-end' : 'flex-start' }}>
        <NativeMenu label={label} options={options} value={value} placeholder={placeholder} tint={c.accent} onChange={onChange} />
      </View>
    </View>
  );
}

/** Pick several; rows toggle, Done closes. The trigger shows the first names and a "+N" for the rest. */
export function MultiSelect({ values, onChange, ...rest }: FieldProps & { values: string[]; onChange: (values: string[]) => void }) {
  const [open, setOpen] = useState(false);
  const sections = toSections(rest);
  const names = sections
    .flatMap((s) => s.options)
    .filter((o) => values.includes(o.value))
    .map((o) => o.label);
  const text = names.length ? names.slice(0, 2).join(', ') + (names.length > 2 ? `, +${names.length - 2}` : '') : (rest.placeholder ?? EMPTY);
  return (
    <>
      <Trigger label={rest.label} text={text} open={open} onPress={() => setOpen(true)} />
      <Picker
        open={open}
        onClose={() => setOpen(false)}
        title={rest.title ?? rest.label ?? ''}
        sections={sections}
        selected={values}
        multiple
        onSelect={(v) => onChange(values.includes(v) ? values.filter((x) => x !== v) : [...values, v])}
      />
    </>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, alignItems: 'center' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    minHeight: 60,
  },
  row: {
    height: ROW_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
  },
  box: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 52,
    paddingHorizontal: space.lg,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 2,
  },
  empty: { alignItems: 'center', gap: space.sm, paddingVertical: space.xxl },
  rowIos: { height: ROW_H, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingHorizontal: space.lg },
  separator: { position: 'absolute', right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  search: { flexDirection: 'row', alignItems: 'center', gap: space.sm, height: 40, paddingHorizontal: space.md, borderRadius: radius.sm },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingHorizontal: space.lg, borderRadius: radius.sm },
});
