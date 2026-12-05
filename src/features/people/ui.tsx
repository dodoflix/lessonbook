/** Small presentational pieces shared by the people screens. */
import { type ReactNode, useState } from 'react';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { currencySymbol } from '@/domain/money';
import { LockedState } from '@/features/privacy/Lock';
import { useEarningsLock } from '@/features/privacy/lock';
import { useT } from '@/i18n';
import { fold } from '@/i18n/search';
import { Button, Chip, ChipRow, Field, Icon, identity, Text } from '@/ui/kit';

import styles from './ui.module.css';

type Tone = 'success' | 'warning' | 'danger' | 'neutral';

export const Badge = ({ label, tone = 'neutral' }: { label: string; tone?: Tone }) => <span className={[styles.badge, tone !== 'neutral' && styles[tone]].filter(Boolean).join(' ')}>{label}</span>;

/** Identity colour picker (native radios). */
export function Swatches({ value, onChange }: { value: number; onChange: (i: number) => void }) {
  const t = useT();
  return (
    <div role="radiogroup" aria-label={t('people.form.color')} className={styles.swatches}>
      {Array.from({ length: 8 }, (_, i) => (
        <label key={i} className={styles.swatch} style={identity(i)}>
          <input type="radio" name="color" checked={i === value} onChange={() => onChange(i)} aria-label={t('people.form.colorN', { n: i + 1 })} />
          <span className={styles.pip} />
          <span className={styles.tick}>
            <Icon name="check" size={18} />
          </span>
        </label>
      ))}
    </div>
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
    <div className={styles.subject}>
      <Field value={value} onChangeText={onChange} placeholder={t('people.form.subject')} aria-label={t('people.form.subject')} autoCapitalize="words" />
      {rows === undefined ? <div className={styles.chipsHold} /> : null /* holds the chips' place while they load */}
      {subjects.length ? (
        // Always the same chips (selected one highlighted): typing never shifts the form.
        <ChipRow>
          {subjects.map((s) => (
            <Chip key={s} label={s} selected={fold(s) === fold(value.trim())} onClick={() => onChange(s)} />
          ))}
        </ChipRow>
      ) : null}
    </div>
  );
}

/** Danger button that asks once more inline. */
export function ConfirmDelete({ label, warning, onConfirm }: { label: string; warning: string; onConfirm: () => void }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button kind="danger" icon="trash-2" label={label} onClick={() => setAsking(true)} />;
  return (
    <div className={styles.confirm} role="alert">
      <Text tone="danger">{warning}</Text>
      <div className={styles.confirmRow}>
        <Button label={t('common.actions.cancel')} onClick={() => setAsking(false)} />
        <Button kind="danger" icon="trash-2" label={t('common.actions.delete')} onClick={onConfirm} />
      </div>
    </div>
  );
}

/** Form body: Enter in any field saves. */
export const FormBody = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => (
  <form
    className={styles.form}
    noValidate
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}>
    {children}
    {/* Enter submits only when the form has a submit button (several text fields otherwise block it). */}
    <button type="submit" hidden />
  </form>
);

/** Rate input with its unit ("$/h" or "$/lesson") inside; the placeholder shows the default rate. */
export function RateField({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid: boolean }) {
  const t = useT();
  const f = useFormat();
  const { locked } = useEarningsLock();
  const { currency, defaultRateCents, billingUnit } = useSettings();
  const lesson = billingUnit === 'lesson';
  const symbol = currencySymbol(currency); // not f.money: that is masked while the PIN lock is on
  const label = t(lesson ? 'money.rate.perLesson' : 'people.form.rate');
  if (locked)
    return (
      <div>
        <Text variant="label" tone="muted">
          {label}
        </Text>
        <LockedState compact />
      </div>
    );
  return (
    <Field
      label={label}
      value={value}
      onChangeText={onChange}
      inputMode="decimal"
      suffix={`${symbol}${t(lesson ? 'people.form.unitLesson' : 'people.form.unitHour')}`}
      placeholder={defaultRateCents > 0 ? t(lesson ? 'money.rate.defaultLesson' : 'people.form.rateDefault', { rate: f.money(defaultRateCents, currency) }) : t('people.form.rateNone')}
      error={invalid ? t('people.form.rateInvalid') : undefined}
    />
  );
}

export const ColorField = ({ value, onChange }: { value: number; onChange: (i: number) => void }) => {
  const t = useT();
  return (
    <div className={styles.colorGroup}>
      <Text variant="label" tone="muted">
        {t('people.form.color')}
      </Text>
      <Swatches value={value} onChange={onChange} />
    </div>
  );
};
