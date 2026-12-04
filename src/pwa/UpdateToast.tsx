import { useRegisterSW } from 'virtual:pwa-register/react';
import { useEffect } from 'react';

import { useT } from '@/i18n';
import { Button, Text } from '@/ui/kit';

import styles from './UpdateToast.module.css';

/** Registers the service worker and shows "Update available — Reload" when a new version waits. Mounted once at the root. */
export function UpdateToast() {
  const t = useT();
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Installed apps stay open for days: look for a new deploy whenever the app becomes visible again.
      // The check is best effort: update() rejects (InvalidStateError, network) while the registration is being
      // replaced or replaced-by-reload, and that must not surface as an unhandled rejection.
      if (reg) document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && void reg.update().catch(() => {}));
    },
  });
  useEffect(() => {
    if (needRefresh) document.documentElement.dataset.update = '1';
  }, [needRefresh]);
  if (!needRefresh) return null;
  return (
    <div className={styles.host}>
      <div role="alert" className={styles.toast}>
        <Text variant="bodyStrong">{t('ui.update.title')}</Text>
        <Button kind="primary" label={t('ui.update.reload')} onClick={() => void updateServiceWorker(true)} />
      </div>
    </div>
  );
}
