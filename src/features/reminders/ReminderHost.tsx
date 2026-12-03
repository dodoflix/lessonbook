import { useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { View } from 'react-native';

import { usePaydays } from '@/features/money/payday';
import { useOnboarded } from '@/features/onboarding/state';
import { useLanguage, useT } from '@/i18n';
import { Button, Card, Icon, IconButton, Reveal, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { type Banner, dismissBanner, useBanners } from './banner';
import { cancelOccurrence, respond } from './respond';
import { requestSync, startReminders } from './scheduler';

/** Keeps OS reminders in sync and routes notification taps/actions. Runs once the workspace is reachable. */
export function useReminders() {
  const onboarded = useOnboarded();
  const navReady = !!useRootNavigationState()?.key;
  const language = useLanguage();

  usePaydays(onboarded);
  useEffect(() => (onboarded && navReady ? startReminders(respond) : undefined), [onboarded, navReady]);
  // Notification text is translated when planned.
  useEffect(() => requestSync(0, 'start'), [language]);
}

function BannerCard({ b }: { b: Banner }) {
  const t = useT();
  const { c } = useTheme();
  const checkin = b.data.kind === 'checkin';
  const go = () => {
    dismissBanner(b.id);
    respond({ action: 'open', data: b.data });
  };
  return (
    <Reveal>
      <Card style={{ gap: space.md, borderColor: c.accent }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
          <Icon name="bell" size={20} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text variant="bodyStrong">{b.title}</Text>
            <Text variant="small" color={c.muted}>
              {b.body}
            </Text>
          </View>
          <IconButton icon="x" label={t('common.actions.close')} onPress={() => dismissBanner(b.id)} />
        </View>
        {checkin ? (
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            <Button kind="primary" icon="check" label={t('reminders.actions.completed')} onPress={go} />
            <Button
              label={t('reminders.actions.cancelled')}
              onPress={() => {
                dismissBanner(b.id);
                void cancelOccurrence(b.data);
              }}
            />
          </View>
        ) : b.data.kind === 'before' ? (
          <View style={{ flexDirection: 'row' }}>
            <Button icon="calendar" label={t('reminders.banner.view')} onPress={go} />
          </View>
        ) : null}
      </Card>
    </Reveal>
  );
}

/** Mount once in the root layout: starts reminders and shows in-app reminders (web, or where the OS can't). */
export function ReminderHost() {
  useReminders();
  const banners = useBanners();
  if (!banners.length) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: space.lg, left: space.lg, right: space.lg, zIndex: 1000, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 440, gap: space.sm }}>
        {banners.map((b) => (
          <BannerCard key={b.id} b={b} />
        ))}
      </View>
    </View>
  );
}
