/**
 * Date and time fields backed by the platform's own picker (web: DateTime.web.tsx).
 * iOS: UIDatePicker, compact style (Apple's pill that opens the calendar / time popover).
 * Android: Material dialogs through DateTimePickerAndroid. Values stay 'YYYY-MM-DD' / 'HH:MM'.
 */
import DateTimePicker, { DateTimePickerAndroid, type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { type ReactNode, useEffect, useMemo } from 'react';
import { Platform, Pressable, View } from 'react-native';

import { toISODate } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { localeTag, useLanguage, useT } from '@/i18n';

import { Icon, type IconName, Text } from './kit';
import { type DateFieldProps, dateFromValue, defaultTime, is24HourLocale, type TimeFieldProps, timeFromValue, timeToValue } from './pickerValue';
import { radius, space, useTheme } from './theme';

/** Locale tag and 12/24h preference, refreshed on language switch (the compiler would otherwise cache localeTag()). */
function useLocale() {
  const lang = useLanguage();
  return useMemo(() => {
    const tag = localeTag();
    return { tag, h24: is24HourLocale(tag) };
  }, [lang]); // eslint-disable-line react-hooks/exhaustive-deps -- `lang` is what localeTag() reads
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

/** Field-looking button; the platform picker opens from it. */
function Trigger({ icon, text, a11y, onPress }: { icon: IconName; text: string; a11y?: string; onPress: () => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y ? `${a11y}, ${text}` : text}
      onPress={onPress}
      style={({ pressed }) => ({
        minHeight: 48,
        minWidth: 140,
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.sm,
        paddingHorizontal: space.lg,
        borderRadius: radius.md,
        backgroundColor: pressed ? c.accentSoft : c.surfaceAlt,
      })}>
      <Icon name={icon} size={18} color={c.accent} />
      <Text tabular>{text}</Text>
    </Pressable>
  );
}

export function DateField({ label, accessibilityLabel, value, onChange, min, max, autoOpen }: DateFieldProps) {
  const { c, dark } = useTheme();
  const f = useFormat();
  const { tag } = useLocale();
  const date = dateFromValue(value);
  const minimumDate = min ? dateFromValue(min) : undefined;
  const maximumDate = max ? dateFromValue(max) : undefined;
  const a11y = accessibilityLabel ?? label;

  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: date,
      mode: 'date',
      design: 'material',
      minimumDate,
      maximumDate,
      onChange: (e: DateTimePickerEvent, d?: Date) => e.type === 'set' && d && onChange(toISODate(d)),
    });
  useEffect(() => {
    if (autoOpen && Platform.OS === 'android') openAndroid();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount

  return (
    <Shell label={label}>
      {Platform.OS === 'ios' ? (
        <DateTimePicker
          accessibilityLabel={a11y}
          value={date}
          mode="date"
          display="compact"
          locale={tag}
          themeVariant={dark ? 'dark' : 'light'}
          accentColor={c.accent}
          minimumDate={minimumDate}
          maximumDate={maximumDate}
          onChange={(_, d) => d && onChange(toISODate(d))}
        />
      ) : (
        <Trigger icon="calendar" text={f.date(value)} a11y={a11y} onPress={openAndroid} />
      )}
    </Shell>
  );
}

export function TimeField({ label, accessibilityLabel, value, onChange, minuteInterval = 5, clearable, autoOpen }: TimeFieldProps) {
  const { c, dark } = useTheme();
  const f = useFormat();
  const t = useT();
  const { tag, h24 } = useLocale();
  const a11y = accessibilityLabel ?? label;

  const openAndroid = () =>
    DateTimePickerAndroid.open({
      value: timeFromValue(value, minuteInterval),
      mode: 'time',
      design: 'material',
      is24Hour: h24,
      onChange: (e: DateTimePickerEvent, d?: Date) => e.type === 'set' && d && onChange(timeToValue(d)),
    });
  useEffect(() => {
    if (autoOpen && Platform.OS === 'android') openAndroid();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once, on mount

  // iOS shows the native pill only while there is a time (it cannot render "empty"); until then a plain button sets the default.
  const native = Platform.OS === 'ios' && value !== null;
  return (
    <Shell label={label}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.xs }}>
        {native ? (
          <DateTimePicker
            accessibilityLabel={a11y}
            value={timeFromValue(value, minuteInterval)}
            mode="time"
            display="compact"
            locale={tag}
            minuteInterval={minuteInterval}
            themeVariant={dark ? 'dark' : 'light'}
            accentColor={c.accent}
            onChange={(_, d) => d && onChange(timeToValue(d))}
          />
        ) : (
          <Trigger
            icon="clock"
            text={value ? f.time(value) : '--:--'}
            a11y={a11y}
            onPress={() => (Platform.OS === 'ios' ? onChange(defaultTime(minuteInterval)) : openAndroid())}
          />
        )}
        {clearable && value ? (
          <Pressable accessibilityRole="button" accessibilityLabel={t('common.actions.close')} hitSlop={8} onPress={() => onChange(null)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="x" size={18} color={c.muted} />
          </Pressable>
        ) : null}
      </View>
    </Shell>
  );
}
