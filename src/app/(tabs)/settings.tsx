import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { loadSampleData } from '@/db/sample';
import { setSetting, useSettings } from '@/db/settings';
import { BillingSettings } from '@/features/money/BillingSettings';
import { chooseLanguage, LANGUAGES, type Language, useLanguage, useT } from '@/i18n';
import { ReminderSettings } from '@/features/reminders';
import { BackupSection, PRIVACY_URL, REPO_URL, SyncSection, TERMS_URL } from '@/sync/SyncSettings';
import { CurrencySelect } from '@/ui/currency';
import { Avatar, Button, Card, Divider, Field, Icon, ListRow, Screen, Section, Segmented, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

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
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
            <Pressable accessibilityRole="button" accessibilityLabel={t('avatar.edit')} onPress={() => router.push('/avatar?teacher=1' as never)}>
              <Avatar name={s.teacherName} avatar={s.teacherAvatar} seed="teacher" size={56} />
              <View style={{ position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent }}>
                <Icon name="edit-2" size={12} color={c.accentText} />
              </View>
            </Pressable>
            <View style={{ flex: 1 }}>
              <Field placeholder={t('settings.profile.name')} accessibilityLabel={t('settings.profile.name')} autoComplete="name" {...name} />
            </View>
          </View>
          <Segmented<Language> value={language} options={LANGUAGES.map((l) => ({ value: l.code, label: l.name }))} onChange={chooseLanguage} />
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
      <BackupSection
        extra={
          <Button
            icon="package"
            label={sampleState === 'done' ? t('settings.sample.done') : t('settings.sample.load')}
            loading={sampleState === 'loading'}
            disabled={sampleState === 'done'}
            onPress={async () => {
              setSampleState('loading');
              await loadSampleData();
              setSampleState('done');
            }}
          />
        }
      />

      <Section title={t('settings.about.title')}>
        <Card style={{ gap: space.xs }}>
          <ListRow
            title={t('settings.about.policy')}
            subtitle={t('settings.about.privacy')}
            leading={<Icon name="lock" size={20} color={c.accent} />}
            trailing={<Icon name="external-link" size={16} color={c.faint} />}
            onPress={() => Linking.openURL(PRIVACY_URL)}
          />
          <Divider />
          <ListRow
            title={t('settings.about.terms')}
            leading={<Icon name="file-text" size={20} color={c.accent} />}
            trailing={<Icon name="external-link" size={16} color={c.faint} />}
            onPress={() => Linking.openURL(TERMS_URL)}
          />
          <Divider />
          <ListRow
            title={t('settings.about.source')}
            subtitle={t('settings.about.version', { version: Constants.expoConfig?.version ?? '' })}
            leading={<Icon name="github" size={20} />}
            trailing={<Icon name="external-link" size={16} color={c.faint} />}
            onPress={() => Linking.openURL(REPO_URL)}
          />
        </Card>
      </Section>
    </Screen>
  );
}
