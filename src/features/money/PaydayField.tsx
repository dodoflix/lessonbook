import { useState } from 'react';

import { useT } from '@/i18n';
import { Chip, Field, Row, Stack, Text } from '@/ui/kit';

const QUICK = [1, 15, 31]; // 31 = last day of the month

/** Day-of-month picker for payday: 1 · 15 · Last day · Other (typed 1–30), never a 31-row list. `value` null = no day chosen yet. */
export function PaydayField({ value, onChange, label, lastLabel }: { value: number | null; onChange: (day: number) => void; label: string; lastLabel: string }) {
  const t = useT();
  const custom = value !== null && !QUICK.includes(value);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(value === null ? '' : String(value));
  const typing = open || custom;
  return (
    <Stack gap="sm">
      <Text variant="label" tone="muted">
        {label}
      </Text>
      <Row wrap>
        {QUICK.map((d) => (
          <Chip
            key={d}
            label={d === 31 ? lastLabel : String(d)}
            selected={value === d && !open}
            onClick={() => {
              onChange(d);
              setOpen(false);
              setText(String(d));
            }}
          />
        ))}
        <Chip label={t('money.lesson.other')} selected={typing} onClick={() => setOpen(true)} />
      </Row>
      {typing ? (
        <Stack maxWidth="field">
          <Field
            aria-label={label}
            value={text}
            inputMode="numeric"
            maxLength={2}
            autoFocus={open && !custom}
            onChangeText={(v) => {
              const digits = v.replace(/\D/g, '');
              setText(digits);
              const n = parseInt(digits, 10);
              if (n >= 1) onChange(Math.min(30, n));
            }}
          />
        </Stack>
      ) : null}
    </Stack>
  );
}
