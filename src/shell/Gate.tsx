import { claimDb, openDb, useDbStatus } from '@/db/db';
import { useT } from '@/i18n';
import { Button, EmptyState, Loading, Text } from '@/ui/kit';

import { bootApp } from './boot';
import styles from './Gate.module.css';

/** Another tab owns the database (Web Locks): offer to take over. */
export function OtherTabScreen() {
  const t = useT();
  return (
    <div className={styles.gate}>
      <EmptyState icon="lock" title={t('ui.otherTab.title')} action={<Button kind="primary" label={t('ui.otherTab.action')} onClick={claimDb} />} />
    </div>
  );
}

/** Not even an in-memory database could be opened. */
export function DbErrorScreen() {
  const t = useT();
  const { error } = useDbStatus();
  return (
    <div className={styles.gate}>
      <EmptyState
        icon="alert-circle"
        title={t('common.errors.dbOpenTitle')}
        body={t('common.errors.dbOpenHint')}
        action={<Button kind="primary" label={t('common.actions.retry')} onClick={() => void openDb().then(bootApp, () => {})} />}
      />
      {error ? (
        <Text variant="small" tone="muted" center className={styles.detail}>
          {error}
        </Text>
      ) : null}
    </div>
  );
}

export const LoadingScreen = () => (
  <div className={styles.gate}>
    <Loading />
  </div>
);

