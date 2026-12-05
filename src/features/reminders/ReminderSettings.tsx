import { useState } from 'react';

import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Card, Notice, Section, Segmented, Stack, Text, Toggle } from '@/ui/kit';

import { usePermission } from './permission';
import { usePrefs } from './prefs';
import { askPermission, sendTest, updatePrefs } from './scheduler';
import { BEFORE_OPTIONS } from './types';

/** Settings → Reminders: lead time and a check-in toggle; permission shows up only while it is missing. */
export function ReminderSettings() {
  const t = useT();
  const f = useFormat();
  const prefs = usePrefs();
  const permission = usePermission();
  const [tested, setTested] = useState(false);
  const blocked = permission.status === 'denied';
  const canAsk = permission.status === 'undetermined' || (blocked && permission.canAskAgain);
  const note = permission.status === 'unsupported' ? t('reminders.settings.unsupported') : blocked && !canAsk ? t('reminders.settings.deniedWeb') : null;

  return (
    <Section
      title={t('reminders.settings.title')}
      icon="bell"
      action={
        <Button
          kind="ghost"
          icon="send"
          label={t('reminders.settings.test')}
          onClick={async () => {
            await sendTest();
            setTested(true);
          }}
        />
      }>
      <Card>
        <Stack gap="lg">
          <Stack gap="sm">
            <Text variant="label" tone="muted">
              {t('reminders.settings.before')}
            </Text>
            <Segmented<string>
              aria-label={t('reminders.settings.before')}
              value={String(prefs.before)}
              options={BEFORE_OPTIONS.map((m) => ({ value: String(m), label: m ? f.duration(m) : t('reminders.settings.off') }))}
              onChange={(v) => void updatePrefs({ before: BEFORE_OPTIONS.find((m) => String(m) === v)! })}
            />
          </Stack>
          <Toggle label={t('reminders.settings.checkIn')} value={prefs.checkIn} onChange={(checkIn) => void updatePrefs({ checkIn })} />
          {canAsk ? <Button icon="bell" label={t('reminders.settings.allow')} onClick={() => void askPermission()} /> : null}
          {note ? (
            <Notice tone="muted" icon="bell-off" plain>
              {note}
            </Notice>
          ) : null}
          {tested ? (
            <Text variant="small" tone="success" role="status">
              {t('reminders.settings.testSent')}
            </Text>
          ) : null}
        </Stack>
      </Card>
    </Section>
  );
}
