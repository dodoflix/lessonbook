import { useEffect, useState } from 'react';

import { useT } from '@/i18n';
import { keepAndUpload } from '@/sync';
import { useSyncState } from '@/sync/status';
import { Button, Card, Notice, Section, Sheet, Stack, Text } from '@/ui/kit';

import { EraseSheet } from './EraseSheet';

/** Syncing stopped because another device erased the Drive data after this one last synced. */
const useWiped = () => useSyncState().error === 'wiped';

/** The choice. Nothing here happens by itself: this device's data is only erased or re-uploaded on a tap. */
function WipedChoice() {
  const t = useT();
  const [erasing, setErasing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const keep = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await keepAndUpload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Stack gap="md">
      <Text as="p">{t('settings.erase.wiped.body')}</Text>
      <Button block kind="danger" icon="trash-2" label={t('settings.erase.wiped.erase')} onClick={() => setErasing(true)} />
      <Button block label={t('settings.erase.wiped.keep')} loading={busy} onClick={() => void keep()} />
      {failed ? (
        <Notice tone="danger" icon="alert-circle" role="alert">
          {t('settings.erase.wiped.keepFailed')}
        </Notice>
      ) : null}
      {erasing ? <EraseSheet scope="device" wiped onClose={() => setErasing(false)} /> : null}
    </Stack>
  );
}

/** Settings: the same choice, always there while syncing is paused. */
export function WipedNotice() {
  const t = useT();
  if (!useWiped()) return null;
  return (
    <Section title={t('settings.erase.wiped.title')} icon="cloud-off">
      <Card>
        <WipedChoice />
      </Card>
    </Section>
  );
}

/** Opens the choice once when it appears, unless the teacher is in the middle of something (a sheet is open or a field has focus). */
export function WipedHost() {
  const t = useT();
  const wiped = useWiped();
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const busy = !!document.querySelector('dialog[open]') || !!document.activeElement?.matches('input, textarea, select, [contenteditable]');
    setOpen(wiped && !busy);
  }, [wiped]);
  if (!wiped || !open) return null;
  return (
    <Sheet title={t('settings.erase.wiped.title')} section="settings" width={440} onClose={() => setOpen(false)}>
      <WipedChoice />
    </Sheet>
  );
}
