import { useState } from 'react';

import { useFirst } from '@/db/db';
import { setSetting, useSettings } from '@/db/settings';
import { parseMoney } from '@/domain/money';
import { useT } from '@/i18n';
import { CurrencySelect } from '@/ui/currency';
import { Field, Grid, Segmented, Stack, Text } from '@/ui/kit';

import { typedAmount } from './amount';
import { useBillingChange } from './billingChange';
import { setPayday } from './payday';
import { PaydayField } from './PaydayField';

/** Settings rows for how the teacher charges and gets paid. Render inside the billing card. */
export function BillingSettings() {
  const t = useT();
  const s = useSettings();
  // Until a payday day is saved nothing is selected and nothing auto-settles.
  const daySaved = !!useFirst<{ id: string }>("SELECT id FROM settings WHERE id = 'paydayDay' AND deleted = 0");
  const [rate, setRate] = useState<string | null>(null);
  const [minutes, setMinutes] = useState<string | null>(null);
  const lesson = s.billingUnit === 'lesson';
  const { ask } = useBillingChange();
  const [resets, setResets] = useState(0); // remounts the payday picker so a declined typed day snaps back

  const setUnit = async (v: 'hour' | 'lesson') => {
    if (v !== s.billingUnit && (await ask(t('money.billing.unitTitle'), t(v === 'lesson' ? 'money.billing.unitToLesson' : 'money.billing.unitToHour')))) await setSetting('billingUnit', v);
  };
  const setCurrency = async (code: string) => {
    if (code !== s.currency && (await ask(t('money.billing.currencyTitle'), t('money.billing.currencyBody', { currency: code })))) await setSetting('currency', code);
  };
  const setMode = async (v: 'per_account' | 'payday') => {
    if (v !== s.payMode && (await ask(t('money.billing.payTitle'), t(v === 'payday' ? 'money.billing.payToPayday' : 'money.billing.payToAccount')))) await setPayday({ payMode: v });
  };
  const setDay = async (day: number) => {
    if (day === s.paydayDay && daySaved) return;
    if (await ask(t('money.billing.payTitle'), t('money.billing.payDay'))) await setPayday({ paydayDay: day });
    else setResets((n) => n + 1);
  };

  return (
    <Stack gap="lg">
      <CurrencySelect value={s.currency} onChange={(code) => void setCurrency(code)} />

      <Stack gap="sm">
        <Text variant="label" tone="muted">
          {t('money.billing.unit')}
        </Text>
        <Segmented
          aria-label={t('money.billing.unit')}
          value={s.billingUnit}
          options={[
            { value: 'hour', label: t('money.billing.hour') },
            { value: 'lesson', label: t('money.billing.lesson') },
          ]}
          onChange={(v) => void setUnit(v)}
        />
      </Stack>

      <Grid columns={2} gap="md">
        <Field
          label={t(lesson ? 'money.rate.perLesson' : 'people.form.rate')}
          value={rate ?? (s.defaultRateCents ? typedAmount(s.defaultRateCents) : '')}
          onChangeText={setRate}
          onBlur={() => {
            if (rate !== null) setSetting('defaultRateCents', Math.max(0, parseMoney(rate) ?? 0));
            setRate(null);
          }}
          inputMode="decimal"
          placeholder="0"
        />
        <Field
          label={t('money.billing.length')}
          value={minutes ?? String(s.lessonMinutes)}
          inputMode="numeric"
          onChangeText={(v) => {
            setMinutes(v);
            const m = parseInt(v, 10);
            if (m >= 5 && m <= 480) setSetting('lessonMinutes', m);
          }}
          onBlur={() => setMinutes(null)}
        />
      </Grid>

      <Stack gap="sm">
        <Text variant="label" tone="muted">
          {t('money.billing.pay')}
        </Text>
        <Segmented
          aria-label={t('money.billing.pay')}
          value={s.payMode}
          options={[
            { value: 'per_account', label: t('money.billing.perAccount') },
            { value: 'payday', label: t('money.billing.payday') },
          ]}
          onChange={(v) => void setMode(v)}
        />
        {s.payMode === 'payday' ? <PaydayField key={resets} deferTyped label={t('money.billing.day')} lastLabel={t('money.billing.lastDay')} value={daySaved ? s.paydayDay : null} onChange={(day) => void setDay(day)} /> : null}
      </Stack>
    </Stack>
  );
}
