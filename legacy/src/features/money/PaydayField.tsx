import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { Chip, Field, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const QUICK = [1, 15, 31]; // 31 = last day of the month

/** Day-of-month picker for payday: 1 · 15 · Last day · Other (typed 1–30), never a 31-row list. */
/** `value` null = no day chosen yet (nothing is selected). */
export function PaydayField({ value, onChange, label, lastLabel }: { value: number | null; onChange: (day: number) => void; label: string; lastLabel: string }) {
  const t = useT();
  const { c } = useTheme();
  const custom = value !== null && !QUICK.includes(value);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(value === null ? '' : String(value));
  const typing = open || custom;
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.muted}>
        {label}
      </Text>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        {QUICK.map((d) => (
          <Chip key={d} label={d === 31 ? lastLabel : String(d)} selected={value === d && !open} onPress={() => { onChange(d); setOpen(false); setText(String(d)); }} />
        ))}
        <Chip label={t('money.lesson.other')} selected={typing} onPress={() => setOpen(true)} />
      </View>
      {typing ? (
        <Field
          accessibilityLabel={label}
          value={text}
          keyboardType="number-pad"
          maxLength={2}
          onChangeText={(v) => {
            const digits = v.replace(/\D/g, '');
            setText(digits);
            const n = parseInt(digits, 10);
            if (n >= 1) onChange(Math.min(30, n));
          }}
          style={{ maxWidth: 160 }}
        />
      ) : null}
    </View>
  );
}
