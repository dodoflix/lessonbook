/** Small presentational pieces shared by the people screens. */
import type { ReactNode } from 'react';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { currencySymbol } from '@/domain/money';
import { LockedState } from '@/features/privacy/Lock';
import { useEarningsLock } from '@/features/privacy/lock';
import { useT } from '@/i18n';
import { fold } from '@/i18n/search';
import { navigate } from '@/nav';
import { Button, Chip, closeSheet, Field, Notice, ScrollRow, Stack, Text } from '@/ui/kit';

import { useLifecycle } from './lifecycle';

/** Subject input with chips of subjects already in use. */
export function SubjectField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT();
  const rows = useQuery<{ subject: string }>(
    `SELECT subject FROM students WHERE deleted = 0 AND subject != '' UNION SELECT subject FROM groups WHERE deleted = 0 AND subject != '' ORDER BY subject COLLATE NOCASE`,
  );
  const subjects = (rows ?? []).map((r) => r.subject).slice(0, 6);
  return (
    <Stack gap="sm">
      <Field value={value} onChangeText={onChange} placeholder={t('people.form.subject')} aria-label={t('people.form.subject')} autoCapitalize="words" />
      {rows === undefined ? <ScrollRow reserve /> : null /* holds the chips' place while they load */}
      {subjects.length ? (
        // Always the same chips (selected one highlighted): typing never shifts the form.
        <ScrollRow>
          {subjects.map((s) => (
            <Chip key={s} label={s} selected={fold(s) === fold(value.trim())} onClick={() => onChange(s)} />
          ))}
        </ScrollRow>
      ) : null}
    </Stack>
  );
}

/** Archive / restore and delete at the bottom of an edit sheet, always visible. Delete is disabled, with the reason, once there is history. */
export function LifecycleSection({ kind, id, row }: { kind: 'student' | 'group'; id: string; row: { name: string; archived: 0 | 1 } }) {
  const t = useT();
  const life = useLifecycle(kind, id, row);
  const student = kind === 'student';
  return (
    <Stack padTop="md">
      <Button
        icon={life.archived ? 'rotate-ccw' : 'archive'}
        label={t(life.archived ? (student ? 'people.form.restoreStudent' : 'people.form.restoreGroup') : student ? 'people.form.archiveStudent' : 'people.form.archiveGroup')}
        onClick={async () => (await (life.archived ? life.restore() : life.archive())) && closeSheet()}
      />
      <Button kind="danger" icon="trash-2" label={t(student ? 'people.form.deleteStudent' : 'people.form.deleteGroup')} disabled={!life.canDelete} onClick={async () => (await life.remove()) && navigate('/students', { replace: true })} />
      {life.blocked ? (
        <Notice plain tone="muted">
          {life.blockedReason}
        </Notice>
      ) : null}
    </Stack>
  );
}

/** Form body: Enter in any field saves. */
export const FormBody = ({ onSubmit, children }: { onSubmit: () => void; children: ReactNode }) => (
  <Stack
    as="form"
    gap="lg"
    onSubmit={(e) => {
      e.preventDefault();
      onSubmit();
    }}>
    {children}
    {/* Enter submits only when the form has a submit button (several text fields otherwise block it). */}
    <button type="submit" hidden />
  </Stack>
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
