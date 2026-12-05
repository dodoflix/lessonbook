import { useEffect } from 'react';

import { usePaydays } from '@/features/money/payday';
import { useOnboarded } from '@/features/onboarding/state';
import { useLanguage, useT } from '@/i18n';
import { Button, Toast, ToastCard } from '@/ui/kit';

import { type Banner, dismissBanner, useBanners } from './banner';
import { cancelOccurrence, respond } from './respond';
import { requestSync, startReminders } from './scheduler';

/** Keeps reminders in sync and routes notification clicks/actions. Runs once the workspace is reachable. */
export function useReminders() {
  const onboarded = useOnboarded();
  const language = useLanguage();

  usePaydays(onboarded);
  useEffect(() => (onboarded ? startReminders(respond) : undefined), [onboarded]);
  // Notification text is translated when planned.
  useEffect(() => requestSync(0, 'start'), [language]);
}

function BannerCard({ b }: { b: Banner }) {
  const t = useT();
  const checkin = b.data.kind === 'checkin';
  const go = () => {
    dismissBanner(b.id);
    respond({ action: 'open', data: b.data });
  };
  return (
    <ToastCard
      icon="bell"
      tone="accent"
      section="today"
      title={b.title}
      body={b.body}
      close={{ label: t('common.actions.close'), onClick: () => dismissBanner(b.id) }}
      actions={
        checkin ? (
          <>
            <Button kind="primary" icon="check" label={t('reminders.actions.completed')} onClick={go} />
            <Button
              label={t('reminders.actions.cancelled')}
              onClick={() => {
                dismissBanner(b.id);
                void cancelOccurrence(b.data);
              }}
            />
          </>
        ) : b.data.kind === 'before' ? (
          <Button icon="calendar" label={t('reminders.banner.view')} onClick={go} />
        ) : undefined
      }
    />
  );
}

/** Mount once in the app shell: starts reminders and shows in-app reminders (the browser cannot schedule system notifications). */
export function ReminderHost() {
  useReminders();
  const banners = useBanners();
  if (!banners.length) return null;
  return (
    <Toast>
      {banners.map((b) => (
        <BannerCard key={b.id} b={b} />
      ))}
    </Toast>
  );
}
