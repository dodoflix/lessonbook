import { useState } from 'react';

import { loadSampleData } from '@/db/sample';
import { setSetting, useSettings } from '@/db/settings';
import { AboutSection } from '@/features/settings/AboutSection';
import { ProfileSection } from '@/features/settings/ProfileSection';
import styles from '@/features/settings/Settings.module.css';
import { BillingSettings } from '@/features/money/BillingSettings';
import { ReminderSettings } from '@/features/reminders';
import { useT } from '@/i18n';
import { InstallRow } from '@/pwa/Install';
import { BackupSection, SyncSection } from '@/sync/SyncSettings';
import { CurrencySelect } from '@/ui/currency';
import { Button, Card, Screen, Section } from '@/ui/kit';

export function Settings() {
  const t = useT();
  const s = useSettings();
  const [sample, setSample] = useState<'idle' | 'loading' | 'done'>('idle');

  return (
    <Screen title={t('settings.title')} section="settings">
      <ProfileSection />

      <Section title={t('settings.billing.title')}>
        <Card className={styles.stack}>
          <CurrencySelect value={s.currency} onChange={(code) => void setSetting('currency', code)} />
          <BillingSettings />
        </Card>
      </Section>

      <ReminderSettings />
      <SyncSection />
      <BackupSection
        extra={
          <Button
            icon="package"
            label={sample === 'done' ? t('settings.sample.done') : t('settings.sample.load')}
            loading={sample === 'loading'}
            disabled={sample === 'done'}
            onClick={async () => {
              setSample('loading');
              await loadSampleData();
              setSample('done');
            }}
          />
        }
      />
      <InstallRow />
      <AboutSection />
    </Screen>
  );
}
