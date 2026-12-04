import { useState } from 'react';
import { View } from 'react-native';

import { useFirst } from '@/db/db';
import { setSetting, useSettings } from '@/db/settings';
import { parseMoney } from '@/domain/money';
import { useT } from '@/i18n';
import { setPayday } from './payday';
import { PaydayField } from './PaydayField';
import { Field, Segmented, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

/** Settings rows for how the teacher charges and gets paid. Render inside the billing card. */
export function BillingSettings() {
  const t = useT();
  const { c } = useTheme();
  const s = useSettings();
  // Until a payday day is saved nothing is selected and nothing auto-settles.
  const daySaved = !!useFirst<{ id: string }>("SELECT id FROM settings WHERE id = 'paydayDay' AND deleted = 0");
  const [rate, setRate] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<string | null>(null);
  const lesson = s.billingUnit === 'lesson';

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

      <View style={{ flexDirection: 'row', gap: space.md }}>
        <View style={{ flex: 1 }}>
          <Field
            label={t(lesson ? 'money.rate.perLesson' : 'people.form.rate')}
            value={rate ?? (s.defaultRateCents ? String(s.defaultRateCents / 100) : '')}
            onChangeText={setRate}
            onBlur={() => {
              if (rate !== null) setSetting('defaultRateCents', Math.max(0, parseMoney(rate) ?? 0));
              setRate(null);
            }}
            keyboardType="decimal-pad"
            placeholder="0"
          />
        </View>
        <View style={{ flex: 1 }}>
          <Field
            label={t('money.billing.length')}
            value={minutes ?? String(s.lessonMinutes)}
            keyboardType="number-pad"
            onChangeText={(v) => {
              setMinutes(v);
              const m = parseInt(v, 10);
              if (m >= 5 && m <= 480) setSetting('lessonMinutes', m);
            }}
            onBlur={() => setMinutes(null)}
          />
        </View>
      </View>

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
          onChange={(v) => void setPayday({ payMode: v })}
        />
        {s.payMode === 'payday' ? (
          <PaydayField label={t('money.billing.day')} lastLabel={t('money.billing.lastDay')} value={daySaved ? s.paydayDay : null} onChange={(day) => void setPayday({ paydayDay: day })} />
        ) : null}
      </View>
    </>
  );
}
