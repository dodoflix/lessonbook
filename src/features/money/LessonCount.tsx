import { useState } from 'react';

import { useT } from '@/i18n';
import { Chip, Field, Row, Stack } from '@/ui/kit';

const QUICK = [1, 2, 3];

/** Lesson-count picker for lesson billing: 1 · 2 · 3 · Other (typed). Replaces the minute chips. */
export function LessonCountField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const t = useT();
  const custom = !QUICK.includes(value);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(String(value));
  const typing = open || custom;
  return (
    <Stack gap="sm">
      <Row wrap>
        {QUICK.map((n) => (
          <Chip
            key={n}
            label={String(n)}
            selected={value === n && !open}
            onClick={() => {
              onChange(n);
              setOpen(false);
              setText(String(n));
            }}
          />
        ))}
        <Chip label={t('money.lesson.other')} selected={typing} onClick={() => setOpen(true)} />
      </Row>
      {typing ? (
        <Stack maxWidth="field">
          <Field
            label={t('money.lesson.count')}
            value={text}
            inputMode="numeric"
            autoFocus={open && !custom}
            onChangeText={(v) => {
              setText(v);
              onChange(Math.min(99, Math.max(0, parseInt(v, 10) || 0)));
            }}
          />
        </Stack>
      ) : null}
    </Stack>
  );
}
