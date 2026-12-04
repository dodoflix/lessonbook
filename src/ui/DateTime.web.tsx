/** Web DateField / TimeField: the browser's own `<input type="date|time">`, styled with tokens. */
import { type ChangeEvent, type CSSProperties, type ReactNode, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { useT } from '@/i18n';

import { Icon, Text } from './kit';
import type { DateFieldProps, TimeFieldProps } from './pickerValue';
import { radius, space, type, useTheme } from './theme';

function useInput(autoOpen?: boolean) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!autoOpen) return;
    try {
      ref.current?.showPicker();
    } catch {
      // Browsers refuse showPicker() without a recent user gesture; the field is still right there to click.
    }
  }, [autoOpen]);
  return ref;
}

/**
 * Browsers report '' or a 0002-style year while a date/time is typed digit by digit; a controlled input
 * would snap back and make typing impossible. Keep such drafts locally and tell the parent only about complete values.
 */
function useTyped(value: string, complete: RegExp, onChange: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? value,
    onChange: (e: ChangeEvent<HTMLInputElement>) => {
      const v = e.target.value;
      setDraft(complete.test(v) ? null : v);
      if (complete.test(v)) onChange(v);
    },
    onBlur: () => setDraft(null),
  };
}

function Shell({ label, children }: { label?: string; children: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.xs, alignItems: 'flex-start' }}>
      {label ? (
        <Text variant="label" color={c.muted}>
          {label}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

function useInputStyle(): CSSProperties {
  const { c, dark } = useTheme();
  return {
    minHeight: 48,
    boxSizing: 'border-box',
    padding: `0 ${space.lg}px`,
    borderRadius: radius.md,
    border: '2px solid transparent',
    backgroundColor: c.surfaceAlt,
    color: c.text,
    fontFamily: type.body.fontFamily,
    fontSize: type.body.fontSize,
    fontVariantNumeric: 'tabular-nums',
    colorScheme: dark ? 'dark' : 'light',
    accentColor: c.accent,
    cursor: 'pointer',
  };
}

const pop = (e: { currentTarget: HTMLInputElement }) => {
  try {
    e.currentTarget.showPicker();
  } catch {
    // Not every browser allows it; the input's own picker icon still works.
  }
};

export function DateField({ label, accessibilityLabel, value, onChange, min, max, autoOpen }: DateFieldProps) {
  const style = useInputStyle();
  const ref = useInput(autoOpen);
  const typed = useTyped(value, /^[1-9]\d{3}-\d\d-\d\d$/, onChange);
  return (
    <Shell label={label}>
      <input ref={ref} type="date" aria-label={accessibilityLabel ?? label} min={min} max={max} onClick={pop} style={style} {...typed} />
    </Shell>
  );
}

export function TimeField({ label, accessibilityLabel, value, onChange, minuteInterval = 5, clearable, autoOpen }: TimeFieldProps) {
  const t = useT();
  const { c } = useTheme();
  const style = useInputStyle();
  const ref = useInput(autoOpen);
  const typed = useTyped(value ?? '', /^\d\d:\d\d$/, onChange);
  return (
    <Shell label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        <input ref={ref} type="time" aria-label={accessibilityLabel ?? label} step={minuteInterval * 60} onClick={pop} style={style} {...typed} />
        {clearable && value ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.actions.close')} hitSlop={8} onPress={() => onChange(null)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={18} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
    </Shell>
  );
}
