import { useState } from 'react';
import { useNavigate } from 'react-router';

import { loadSampleData, removeSampleData, useHasSampleData } from '@/db/sample';
import { exportIcs } from '@/features/calendar/share';
import { EraseEntry } from '@/features/erase/EraseEntry';
import { WipedNotice } from '@/features/erase/Wiped';
import { BillingSettings } from '@/features/money/BillingSettings';
import { localCounts } from '@/features/onboarding/data';
import { LockGate } from '@/features/privacy/Lock';
import { PrivacySection } from '@/features/privacy/PrivacySection';
import { ReminderSettings } from '@/features/reminders';
import { AboutSection } from '@/features/settings/AboutSection';
import { ProfileSection } from '@/features/settings/ProfileSection';
import { SoundSection } from '@/features/settings/SoundSection';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { InstallRow } from '@/pwa/Install';
import { BackupSection, SyncSection } from '@/sync/SyncSettings';
import { Button, Card, confirm, IconButton, Screen, Section, Stack, useLayout } from '@/ui/kit';

export function Settings() {
  const t = useT();
  const { wide } = useLayout();
  const navigate = useNavigate();
  const hasSample = useHasSampleData();
  const [sampleBusy, setSampleBusy] = useState(false);
  // idx 0 = the app was opened on this page (nothing to go back to).
  const back = () => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/'));

  const toggleSample = async () => {
    if (hasSample) {
      if (!(await confirm({ title: t('settings.sample.removeTitle'), body: t('settings.sample.removeBody'), confirmLabel: t('settings.sample.remove'), danger: true }))) return;
    } else {
      const { students, groups, lessons } = await localCounts();
      if (students + groups + lessons > 0 && !(await confirm({ title: t('settings.sample.confirmTitle'), body: t('settings.sample.confirmBody'), confirmLabel: t('settings.sample.load') }))) return;
    }
    setSampleBusy(true);
    try {
      await (hasSample ? removeSampleData() : loadSampleData());
    } finally {
      setSampleBusy(false);
    }
  };

  return (
    <Screen
      title={t('settings.title')}
      subtitle={t('settings.subtitle')}
      section="settings"
      leading={wide ? undefined : <IconButton icon="arrow-left" label={t('settings.back')} onClick={back} />}>
      <ProfileSection />

      <Section title={t('settings.billing.title')} icon="credit-card">
        <Card>
          <Stack gap="lg">
            <LockGate>
              <BillingSettings />
            </LockGate>
          </Stack>
        </Card>
      </Section>

      <PrivacySection />

      <ReminderSettings />
      <SoundSection />
      <WipedNotice />
      <SyncSection />
      <BackupSection
        extra={
          <>
            <Button icon={hasSample ? 'trash-2' : 'package'} kind={hasSample ? 'danger' : undefined} label={hasSample ? t('settings.sample.remove') : t('settings.sample.load')} loading={sampleBusy || hasSample === undefined} onClick={() => void toggleSample()} />
            <Button icon="download" label={t('money.export.action')} onClick={() => openModal('/export')} />
            <Button icon="calendar" label={t('calendar.export')} onClick={() => void exportIcs()} />
            <EraseEntry />
          </>
        }
      />
      <InstallRow />
      <AboutSection />
    </Screen>
  );
}
