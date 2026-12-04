import { useState } from 'react';

import { useFirst } from '@/db/db';
import { setSetting, useSettings } from '@/db/settings';
import { parseMoney } from '@/domain/money';
import { useT } from '@/i18n';
import { Field, Segmented, Text } from '@/ui/kit';

import { typedAmount } from './amount';
import styles from './money.module.css';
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

  return (
    <div className={styles.billing}>
      <div className={styles.stack}>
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
          onChange={(v) => setSetting('billingUnit', v)}
        />
      </div>

      <div className={styles.pair}>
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
      </div>

      <div className={styles.stack}>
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
          onChange={(v) => void setPayday({ payMode: v })}
        />
        {s.payMode === 'payday' ? <PaydayField label={t('money.billing.day')} lastLabel={t('money.billing.lastDay')} value={daySaved ? s.paydayDay : null} onChange={(day) => void setPayday({ paydayDay: day })} /> : null}
      </div>
    </div>
  );
}
