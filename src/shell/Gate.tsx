import { claimDb, openDb, useDbStatus } from '@/db/db';
import { useT } from '@/i18n';
import { Button, Center, EmptyState, Loading, Stack, Text } from '@/ui/kit';

import { bootApp } from './boot';

/** Another tab owns the database (Web Locks): offer to take over. */
export function OtherTabScreen() {
  const t = useT();
  return (
    <Center fill>
      <EmptyState icon="lock" title={t('ui.otherTab.title')} action={<Button kind="primary" label={t('ui.otherTab.action')} onClick={claimDb} />} />
    </Center>
  );
}

/** Not even an in-memory database could be opened. */
export function DbErrorScreen() {
  const t = useT();
  const { error } = useDbStatus();
  return (
    <Center fill gap="none">
      <EmptyState
        icon="alert-circle"
        title={t('common.errors.dbOpenTitle')}
        body={t('common.errors.dbOpenHint')}
        action={<Button kind="primary" label={t('common.actions.retry')} onClick={() => void openDb().then(bootApp, () => {})} />}
      />
      {error ? (
        <Stack padX="xl">
          <Text variant="small" tone="muted" center breakAnywhere>
            {error}
          </Text>
        </Stack>
      ) : null}
    </Center>
  );
}

export const LoadingScreen = () => (
  <Center fill>
    <Loading />
  </Center>
);
