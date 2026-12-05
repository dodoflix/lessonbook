import { useEffect, useRef, useState } from 'react';

import { assertNoOtherWindow, EraseBlockedError } from '@/db/db';
import { localCounts } from '@/features/onboarding/data';
import type { LocalCounts } from '@/features/onboarding/decide';
import { askPin } from '@/features/privacy/PinSheet';
import { useEarningsLock } from '@/features/privacy/lock';
import { useLanguage, useT } from '@/i18n';
import { eraseDriveData, pauseSync, resumeSync } from '@/sync';
import { exportBackup } from '@/sync/backup';
import { syncErrorText } from '@/sync/messages';
import { useSyncState } from '@/sync/status';
import { SyncError } from '@/sync/types';
import { Button, closeSheet, Field, Notice, Row, Sheet, Stack, Text } from '@/ui/kit';

import { eraseThisDevice } from './erase';
import { matchesWord } from './word';

export type EraseScope = 'device' | 'all';

/**
 * "Delete data": choose what to erase (this device, or this device and Google Drive when connected), then confirm it the hard way:
 * what goes is spelled out, a backup can be exported first, the teacher types a word, and the earnings PIN is asked when one is set.
 * `scope` skips the choice (the other-device prompt only offers this device); `wiped` says Drive was already erased.
 */
export function EraseSheet({ scope: fixed, wiped, onClose }: { scope?: EraseScope; wiped?: boolean; onClose: () => void }) {
  const t = useT();
  const lang = useLanguage();
  const { connected } = useSyncState();
  const { enabled: pinOn } = useEarningsLock();
  const choosing = !fixed && connected;
  const [scope, setScope] = useState<EraseScope | null>(fixed ?? (connected ? null : 'device'));
  const [word, setWord] = useState('');
  const [busy, setBusy] = useState(false);
  const [exported, setExported] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [counts, setCounts] = useState<LocalCounts>();
  // Drive is already gone when erasing this device fails afterwards: a retry must not need the (forgotten) Google sign-in again.
  const driveDone = useRef(false);

  useEffect(() => {
    void localCounts().then(setCounts);
  }, []);

  const typed = scope ? t('settings.erase.word.value') : '';
  const ready = scope !== null && matchesWord(word, typed, lang);

  const backup = async () => {
    setError(null);
    try {
      await exportBackup();
      setExported(true);
    } catch {
      setError(t('settings.backup.exportFailed'));
    }
  };

  const erase = async () => {
    if (!scope || !ready || busy) return;
    if (pinOn && !(await askPin('verify'))) return;
    setBusy(true);
    setError(null);
    await pauseSync();
    try {
      if (scope === 'all' && !driveDone.current) {
        await assertNoOtherWindow(); // refuse before Drive is touched
        await eraseDriveData();
        driveDone.current = true;
      }
      await eraseThisDevice();
    } catch (e) {
      resumeSync();
      setBusy(false);
      if (e instanceof EraseBlockedError) setError(t('settings.erase.errors.blocked', { done: driveDone.current ? t('settings.erase.errors.driveGone') : t('settings.erase.errors.nothing') }));
      else if (e instanceof SyncError) setError(t('settings.erase.errors.drive', { reason: syncErrorText(t, e.code).message }));
      else setError(t('settings.erase.errors.failed', { done: driveDone.current ? t('settings.erase.errors.driveGone') : t('settings.erase.errors.nothing') }));
    }
  };

  const list = counts
    ? [t('settings.erase.counts.students', { count: counts.students }), t('settings.erase.counts.groups', { count: counts.groups }), t('settings.erase.counts.lessons', { count: counts.lessons })].join(', ')
    : '…';

  return (
    <Sheet title={scope ? t(`settings.erase.${scope}.title`) : t('settings.erase.title')} section="settings" width={480} onClose={onClose}>
      {scope === null ? (
        <Stack gap="lg">
          <Text as="p" tone="muted">
            {t('settings.erase.intro')}
          </Text>
          <Stack gap="xs">
            <Button block icon="hard-drive" label={t('settings.erase.device.choose')} onClick={() => setScope('device')} />
            <Text variant="small" tone="muted" as="p">
              {t('settings.erase.device.help')}
            </Text>
          </Stack>
          <Stack gap="xs">
            <Button block kind="danger" icon="trash-2" label={t('settings.erase.all.choose')} onClick={() => setScope('all')} />
            <Text variant="small" tone="muted" as="p">
              {t('settings.erase.all.help')}
            </Text>
          </Stack>
        </Stack>
      ) : (
        <Stack
          as="form"
          gap="lg"
          onSubmit={(e) => {
            e.preventDefault();
            void erase();
          }}>
          <Notice tone="danger" icon="alert-triangle">
            {t('settings.erase.cannotUndo')}
          </Notice>
          <Text as="p">{t(`settings.erase.${scope}.what`, { list })}</Text>
          <Text as="p" tone="muted">
            {scope === 'all' ? t('settings.erase.all.after') : wiped ? t('settings.erase.wiped.after') : connected ? t('settings.erase.device.after') : t('settings.erase.device.afterLocal')}
          </Text>
          <Button icon={exported ? 'check-circle' : 'download'} label={exported ? t('settings.erase.backupDone') : t('settings.erase.backup')} disabled={busy} onClick={() => void backup()} />
          <Field
            label={t('settings.erase.word.label', { word: typed })}
            hint={t('settings.erase.word.hint')}
            value={word}
            onChangeText={setWord}
            autoCapitalize="none"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            disabled={busy}
            autoFocus
          />
          <Row justify="between" gap="sm">
            <Button label={choosing ? t('settings.erase.back') : t('common.actions.cancel')} disabled={busy} onClick={choosing ? () => (setScope(null), setWord('')) : () => closeSheet()} />
            <Button kind="danger" type="submit" icon="trash-2" label={t(`settings.erase.${scope}.action`)} disabled={!ready} loading={busy} />
          </Row>
          {error ? (
            <Notice tone="danger" icon="alert-circle" role="alert">
              {error}
            </Notice>
          ) : null}
        </Stack>
      )}
    </Sheet>
  );
}
