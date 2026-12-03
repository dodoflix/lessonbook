import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { loadSampleData } from '@/db/sample';
import { setSetting, useSettings } from '@/db/settings';
import { BillingSettings } from '@/features/money/BillingSettings';
import { chooseLanguage, LANGUAGES, type Language, useLanguage, useT } from '@/i18n';
import { ReminderSettings } from '@/features/reminders';
import { BackupSection, REPO_URL, SyncSection } from '@/sync/SyncSettings';
import { CurrencySelect } from '@/ui/currency';
import { Avatar, Button, Card, Field, Icon, ListRow, Screen, Section, Segmented, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const;

/** Text field that edits freely and commits once, on blur. */
function useDraft(saved: string, commit: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null);
  return {
    value: draft ?? saved,
    onChangeText: setDraft,
    onBlur: () => {
      if (draft !== null) commit(draft);
      setDraft(null);
    },
  };
}

export default function SettingsScreen() {
  const t = useT();
  const { c } = useTheme();
  const language = useLanguage();
  const s = useSettings();
  const [sampleState, setSampleState] = useState<'idle' | 'loading' | 'done'>('idle');

  const name = useDraft(s.teacherName, (v) => setSetting('teacherName', v.trim()));

  return (
    <Screen title={t('settings.title')}>
      <Section title={t('settings.profile.title')}>
        <Card style={{ gap: space.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
            <Avatar name={s.teacherName} avatar={s.teacherAvatar} seed="teacher" size={56} />
            <Button icon="smile" label={t('settings.profile.customize')} onPress={() => router.push('/avatar?teacher=1' as never)} />
          </View>
          <Field label={t('settings.profile.name')} hint={t('settings.profile.nameHint')} placeholder={t('settings.profile.namePlaceholder')} autoComplete="name" {...name} />
          <View style={{ gap: space.xs }}>
            <Text variant="label" color={c.muted}>
              {t('settings.language.title')}
            </Text>
            <Segmented<Language> value={language} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} onChange={chooseLanguage} />
          </View>
        </Card>
      </Section>

      <Section title={t('settings.billing.title')}>
        <Card style={{ gap: space.lg }}>
          <CurrencySelect value={s.currency} onChange={(code) => setSetting('currency', code)} />
          <BillingSettings />
        </Card>
      </Section>

      <ReminderSettings />
      <SyncSection />
      <BackupSection />

      <Section title={t('settings.sample.title')}>
        <Card style={{ gap: space.md }}>
          <Text color={c.muted}>{t('settings.sample.body')}</Text>
          <View style={wrap}>
            <Button
              icon="package"
              label={t('settings.sample.load')}
              loading={sampleState === 'loading'}
              onPress={async () => {
                setSampleState('loading');
                await loadSampleData();
                setSampleState('done');
              }}
            />
          </View>
          {sampleState === 'done' ? (
            <Text variant="small" color={c.success}>
              {t('settings.sample.done')}
            </Text>
          ) : null}
        </Card>
      </Section>

      <Section title={t('settings.about.title')}>
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
            <Icon name="lock" size={20} color={c.accent} />
            <Text style={{ flex: 1 }}>{t('settings.about.privacy')}</Text>
          </View>
          <ListRow
            title={t('settings.about.source')}
            subtitle={REPO_URL.replace('https://', '')}
            leading={<Icon name="github" size={20} />}
            trailing={<Icon name="external-link" size={16} color={c.faint} />}
            onPress={() => Linking.openURL(REPO_URL)}
          />
          <Text variant="small" color={c.muted}>
            {t('settings.about.version', { version: Constants.expoConfig?.version ?? '' })}
          </Text>
        </Card>
      </Section>
    </Screen>
  );
}
