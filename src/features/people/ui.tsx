/** Small presentational pieces shared by the people screens. */
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { useQuery } from '@/db/db';
import { useT } from '@/i18n';
import { fold } from '@/i18n/search';
import { Button, Chip, ChipRow, Field, Icon, Text } from '@/ui/kit';
import { ease } from '@/ui/motion';
import { radius, space, useTheme } from '@/ui/theme';

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

export function Badge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const { c } = useTheme();
  const [bg, fg] = { success: [c.successSoft, c.success], warning: [c.warningSoft, c.warning], danger: [c.dangerSoft, c.danger], neutral: [c.surfaceAlt, c.muted] }[tone];
  return (
    <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 8, paddingVertical: 2 }}>
      <Text variant="caption" color={fg}>
        {label}
      </Text>
    </View>
  );
}

/** Rounded progress bar that eases to its value. */
export function ProgressBar({ ratio }: { ratio: number }) {
  const { c, sections } = useTheme();
  const w = useSharedValue(ratio);
  useEffect(() => {
    w.value = withTiming(ratio, { duration: 320, easing: ease });
  }, [ratio, w]);
  const fill = useAnimatedStyle(() => ({ width: `${Math.round(w.value * 100)}%` }));
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surfaceAlt, overflow: 'hidden' }}>
      <Animated.View style={[{ height: 8, borderRadius: 4, backgroundColor: sections.students.solid }, fill]} />
    </View>
  );
}

/** Identity color picker. */
export function Swatches({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  const { palette } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.md }}>
      {palette.map((p, i) => (
        <Pressable
          key={i}
          accessibilityRole="radio"
          accessibilityLabel={t('people.form.colorN', { n: i + 1 })}
          accessibilityState={{ selected: i === value }}
          onPress={() => onChange(i)}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: p.bg, borderWidth: 2, borderColor: i === value ? p.fg : 'transparent' }}>
          {i === value ? <Icon name="check" size={18} color={p.fg} /> : <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: p.fg, opacity: 0.55 }} />}
        </Pressable>
      ))}
    </View>
  );
}

/** Subject input with chips of subjects already in use. */
export function SubjectField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  const rows = useQuery<{ subject: string }>(
    `SELECT subject FROM students WHERE deleted = 0 AND subject != '' UNION SELECT subject FROM groups WHERE deleted = 0 AND subject != '' ORDER BY subject COLLATE NOCASE`,
  );
  const subjects = (rows ?? []).map((r) => r.subject).slice(0, 6);
  return (
    <View style={{ gap: space.sm }}>
      <Field value={value} onChangeText={onChange} placeholder={t('people.form.subject')} accessibilityLabel={t('people.form.subject')} autoCapitalize="words" />
      {rows === undefined ? <View style={{ height: 38 }} /> : null /* holds the chips' place while they load */}
      {subjects.length ? (
        // Always the same chips (selected one highlighted): typing never shifts the form.
        <ChipRow>
          {subjects.map((s) => (
            <Chip key={s} label={s} selected={fold(s) === fold(value.trim())} onPress={() => onChange(s)} />
          ))}
        </ChipRow>
      ) : null}
    </View>
  );
}

/** Danger button that asks once more inline (Alert is a no-op on web). */
export function ConfirmDelete({ label, warning, onConfirm }: { label: string; warning: string; onConfirm: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button kind="danger" icon="trash-2" label={label} onPress={() => setAsking(true)} />;
  return (
    <View style={{ gap: space.md }}>
      <Text color={c.danger}>{warning}</Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button label={t('common.actions.cancel')} onPress={() => setAsking(false)} style={{ flex: 1 }} />
        <Button kind="danger" icon="trash-2" label={t('common.actions.delete')} onPress={onConfirm} style={{ flex: 1 }} />
      </View>
    </View>
  );
}
