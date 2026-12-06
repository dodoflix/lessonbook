import { useEffect, useState } from 'react';
import { useLocation } from 'react-router';

import { useOnboarded } from '@/features/onboarding/state';
import { useT } from '@/i18n';
import { navigate } from '@/nav';
import { confirm, IconButton, Notice, Row, Button, useLayout } from '@/ui/kit';

import { connectGoogle } from './manager';
import { indicatorOf, shouldPromptReconnect } from './reconnect';
import { useSyncState } from './status';

/** One prompt per launch (module state: it resets when the page reloads). */
let prompted = false;

/**
 * Mounted once in App. When Drive was connected but Google refused to renew quietly, offers "Continue with Google"
 * right after the app shows, instead of leaving the teacher to work without sync. Renders nothing itself.
 */
export function ReconnectPrompt() {
  const t = useT();
  const s = useSyncState();
  const onboarded = useOnboarded();
  const { pathname } = useLocation();
  const needsReconnect = s.needsSignIn && s.error === 'auth';

  useEffect(() => {
    if (prompted || !needsReconnect) return;
    const check = () => {
      const busy = !onboarded || pathname === '/onboarding' || pathname === '/oauth' || !!document.querySelector('dialog[open]');
      if (!shouldPromptReconnect({ connected: s.connected, needsReconnect, online: navigator.onLine, busy, redirecting: s.redirecting, promptedThisLaunch: prompted })) return;
      prompted = true;
      void confirm({ title: t('settings.sync.reconnectPrompt.title'), body: t('settings.sync.reconnectPrompt.body'), confirmLabel: t('settings.sync.reconnectPrompt.confirm'), cancelLabel: t('settings.sync.reconnectPrompt.later') }).then((ok) => ok && connectGoogle().catch(() => {}));
    };
    check();
    const timer = setInterval(check, 1500); // sheets are dialogs: wait until none is open
    window.addEventListener('online', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', check);
    };
  }, [s.connected, s.redirecting, needsReconnect, onboarded, pathname, t]);

  return null;
}

const DISMISSED = 'sync_notice_dismissed';

/** Top of Today on phones (the sidebar badge says the same on wide screens): Drive needs the teacher. Dismissed for the session. */
export function ReconnectNotice() {
  const t = useT();
  const s = useSyncState();
  const { wide } = useLayout();
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem(DISMISSED) === '1');
  const kind = indicatorOf(s);
  if (wide || dismissed || (kind !== 'reconnect' && kind !== 'paused')) return null;
  return (
    <Notice
      icon="cloud-off"
      role="status"
      action={
        <Row>
          <Button label={kind === 'reconnect' ? t('settings.sync.notice.reconnect') : t('settings.sync.notice.settings')} loading={s.redirecting} onClick={() => (kind === 'reconnect' ? void connectGoogle().catch(() => {}) : navigate('/settings'))} />
          <IconButton
            icon="x"
            label={t('settings.sync.notice.dismiss')}
            onClick={() => {
              sessionStorage.setItem(DISMISSED, '1');
              setDismissed(true);
            }}
          />
        </Row>
      }>
      {kind === 'reconnect' ? t('settings.sync.notice.reconnectText') : t('settings.sync.notice.pausedText')}
    </Notice>
  );
}
