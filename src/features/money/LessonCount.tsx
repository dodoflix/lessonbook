import { useState } from 'react';
import { View } from 'react-native';

import { useT } from '@/i18n';
import { Chip, Field } from '@/ui/kit';
import { space } from '@/ui/theme';

const QUICK = [1, 2, 3];

/** Lesson-count picker for lesson billing: 1 · 2 · 3 · Other (typed). Replaces the minute chips. */
export function LessonCountField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const t = useT();
  const custom = !QUICK.includes(value);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(String(value));
  const typing = open || custom;
  return (
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        {QUICK.map((n) => (
          <Chip key={n} label={t('money.lesson.n', { count: n })} selected={value === n && !open} onPress={() => { onChange(n); setOpen(false); setText(String(n)); }} />
        ))}
        <Chip label={t('money.lesson.other')} selected={typing} onPress={() => setOpen(true)} />
      </View>
      {typing ? (
        <Field
          label={t('money.lesson.count')}
          value={text}
          keyboardType="number-pad"
          onChangeText={(v) => {
            setText(v);
            onChange(Math.min(99, Math.max(0, parseInt(v, 10) || 0)));
          }}
          style={{ maxWidth: 160 }}
        />
      ) : null}
    </View>
  );
}
