import { useState } from 'react';
import { View } from 'react-native';

import { setSetting, useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { parseMoney } from '@/domain/money';
import { useT } from '@/i18n';
import { changePaydayDay } from './payday';
import { Chip, Field, Segmented, Select, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const LENGTHS = [30, 40, 45, 50, 60];
const DAYS = Array.from({ length: 31 }, (_, i) => i + 1);

/** Settings rows for how the teacher charges and gets paid. Render inside the billing card. */
export function BillingSettings() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const s = useSettings();
  const [rate, setRate] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<string | null>(null);
  const [custom, setCustom] = useState(false);
  const lesson = s.billingUnit === 'lesson';
  const typing = custom || !LENGTHS.includes(s.lessonMinutes);

  return (
    <>
      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          {t('money.billing.unit')}
        </Text>
        <Segmented
          value={s.billingUnit}
          options={[
            { value: 'hour', label: t('money.billing.hour') },
            { value: 'lesson', label: t('money.billing.lesson') },
          ]}
          onChange={(v) => setSetting('billingUnit', v)}
        />
      </View>

      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          {t(lesson ? 'money.billing.length' : 'money.billing.defaultLength')}
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {LENGTHS.map((m) => (
            <Chip key={m} label={f.duration(m)} selected={s.lessonMinutes === m && !custom} onPress={() => { setSetting('lessonMinutes', m); setCustom(false); setMinutes(null); }} />
          ))}
          <Chip label={t('money.lesson.other')} selected={typing} onPress={() => setCustom(true)} />
        </View>
        {typing ? (
          <Field
            label={t('money.billing.minutes')}
            value={minutes ?? String(s.lessonMinutes)}
            keyboardType="number-pad"
            onChangeText={(v) => {
              setMinutes(v);
              const m = parseInt(v, 10);
              if (m >= 5 && m <= 480) setSetting('lessonMinutes', m);
            }}
            onBlur={() => setMinutes(null)}
            style={{ maxWidth: 160 }}
          />
        ) : null}
      </View>

      <Field
        label={t(lesson ? 'money.billing.rateLesson' : 'money.billing.rateHour', { currency: s.currency })}
        value={rate ?? (s.defaultRateCents ? String(s.defaultRateCents / 100) : '')}
        onChangeText={setRate}
        onBlur={() => {
          if (rate !== null) setSetting('defaultRateCents', Math.max(0, parseMoney(rate) ?? 0));
          setRate(null);
        }}
        keyboardType="decimal-pad"
        placeholder="0"
      />

      <View style={{ gap: space.sm }}>
        <Text variant="label" color={c.muted}>
          {t('money.billing.pay')}
        </Text>
        <Segmented
          value={s.payMode}
          options={[
            { value: 'per_account', label: t('money.billing.perAccount') },
            { value: 'payday', label: t('money.billing.payday') },
          ]}
          onChange={(v) => setSetting('payMode', v)}
        />
        {s.payMode === 'payday' ? (
          <Select
            label={t('money.billing.day')}
            value={String(s.paydayDay)}
            options={DAYS.map((d) => ({ value: String(d), label: d === 31 ? t('money.billing.lastDay') : String(d) }))}
            onChange={(v) => changePaydayDay(Number(v))}
          />
        ) : null}
      </View>
    </>
  );
}
