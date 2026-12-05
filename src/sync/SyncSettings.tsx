import { type ReactNode, useEffect, useState } from 'react';

import { getMeta } from '@/db/db';
import { useT } from '@/i18n';
import { Button, Card, Field, FileButton, Fill, Icon, Row, Section, Stack, Text } from '@/ui/kit';

import { previewBackup, exportBackup, restoreBackup, type RestorePreview } from './backup';
import { builtInClientId, setCustomClientId } from './google';
import { connectGoogle, disconnectGoogle, syncNow } from './manager';
import { agoText, syncErrorText } from './messages';
import { useClock } from './SyncBadge';
import { useSyncState } from './status';

export const REPO_URL = 'https://github.com/dodoflix/lessonbook';
/** Same-origin legal pages (public/privacy, public/terms), base-path aware. */
export const PRIVACY_URL = `${import.meta.env.BASE_URL}privacy/`;
export const TERMS_URL = `${import.meta.env.BASE_URL}terms/`;
const GUIDE_URL = `${REPO_URL}/blob/main/docs/sync.md#google-drive`;

/** Connect with one tap, or show the connection and its status. */
export function SyncSection() {
  const t = useT();
  const s = useSyncState();
  const now = useClock();
  const [advanced, setAdvanced] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null); // null = still loading
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    void getMeta('google_client_id').then((v) => setClientId(v ?? ''));
  }, []);
  // Builds without a built-in Google ID cannot connect until the teacher pastes their own.
  const needsOwnId = !builtInClientId && clientId !== null && !clientId.trim();

  const connect = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (clientId !== null) await setCustomClientId(clientId);
      await connectGoogle();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (s.connected) {
    const problem = s.error ? syncErrorText(t, s.error) : s.pending ? { message: t('settings.sync.pending.message'), hint: t('settings.sync.pending.hint') } : null;
    const calm = s.state === 'offline' || s.needsSignIn || s.pending || s.error === 'wiped'; // nothing is lost: no alarm
    return (
      <Section title={t('settings.sync.title')} icon="cloud">
        <Card>
          <Stack>
            <Row gap="md" align="start">
              <Icon name="cloud" size={22} tone="accent" />
              <Fill gap="2xs">
                <Text variant="bodyStrong" breakAnywhere>
                  {t('settings.sync.connected')}
                </Text>
                {s.account ? (
                  <Text variant="small" tone="muted" breakAnywhere>
                    {s.account}
                  </Text>
                ) : null}
                {problem ? (
                  <>
                    <Text variant="small" tone={calm ? 'muted' : 'danger'} role={calm ? undefined : 'alert'} breakAnywhere>
                      {problem.message}
                    </Text>
                    <Text variant="small" tone="muted" breakAnywhere>
                      {problem.hint}
                    </Text>
                  </>
                ) : (
                  <Text variant="small" tone="muted" aria-live="polite" breakAnywhere>
                    {s.state === 'syncing' ? t('settings.sync.syncing') : s.lastSyncedAt ? t('settings.sync.lastSynced', { ago: agoText(t, s.lastSyncedAt, now) }) : t('settings.sync.notYet')}
                  </Text>
                )}
                {s.skipped > 0 ? (
                  <Text variant="small" tone="warning" breakAnywhere>
                    {t('settings.sync.skipped', { count: s.skipped })}
                  </Text>
                ) : null}
              </Fill>
            </Row>
            <Row wrap>
              {s.needsSignIn ? (
                <Button kind="primary" icon="log-in" label={t('settings.sync.signInAgain')} loading={busy || s.redirecting} onClick={connect} />
              ) : (
                <Button icon="refresh-cw" label={t('settings.sync.syncNow')} loading={s.state === 'syncing'} onClick={() => void syncNow()} />
              )}
              <Button kind="ghost" label={t('settings.sync.disconnect')} onClick={() => void disconnectGoogle()} />
            </Row>
          </Stack>
        </Card>
      </Section>
    );
  }

  const showId = advanced || needsOwnId;
  return (
    <Section title={t('settings.sync.title')} icon="cloud">
      <Card>
        <Stack>
          <Row gap="md" align="start">
            <Icon name="hard-drive" size={22} tone="muted" />
            <Fill gap="2xs">
              <Text variant="bodyStrong" breakAnywhere>
                {t('settings.sync.local')}
              </Text>
              <Text variant="small" tone="muted" breakAnywhere>
                {t('onboarding.sync.googleBody')}
              </Text>
            </Fill>
          </Row>
          <Row wrap>
            <Button kind="primary" icon="cloud" label={s.redirecting ? t('settings.sync.opening') : t('settings.sync.connect')} loading={busy || s.redirecting} disabled={needsOwnId} onClick={connect} />
            <Button kind="ghost" icon={showId ? 'chevron-up' : 'chevron-down'} label={t('settings.sync.advanced')} aria-expanded={showId} disabled={needsOwnId} onClick={() => setAdvanced(!advanced)} />
          </Row>
          {failed ? (
            <Text variant="small" tone="danger" role="alert">
              {t('settings.sync.connectFailed')}
            </Text>
          ) : null}
          {showId ? (
            <Stack gap="sm">
              <Text variant="small" tone="muted">
                {t('settings.sync.advancedHelp')}
              </Text>
              <Field
                label={t('settings.sync.clientId')}
                hint={needsOwnId ? t('settings.sync.clientIdRequired') : t('settings.sync.clientIdHelp')}
                value={clientId ?? ''}
                onChangeText={setClientId}
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                placeholder="123456789-abc.apps.googleusercontent.com"
              />
              <Row>
                <Button kind="ghost" icon="external-link" label={t('settings.sync.howTo')} onClick={() => window.open(GUIDE_URL, '_blank', 'noopener')} />
              </Row>
            </Stack>
          ) : null}
        </Stack>
      </Card>
    </Section>
  );
}

type Message = { tone: 'success' | 'danger'; text: string };

/** Export / restore a backup file. */
export function BackupSection({ extra }: { extra?: ReactNode }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<RestorePreview | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const guard = async (fn: () => Promise<void>, failed: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch {
      setMessage({ tone: 'danger', text: failed });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t('settings.backup.title')} icon="database">
      <Card>
        <Stack>
          <Row wrap>
            <Button icon="download" label={t('settings.backup.export')} disabled={busy} onClick={() => void guard(exportBackup, t('settings.backup.exportFailed'))} />
            <FileButton icon="upload" label={t('settings.backup.restore')} disabled={busy} accept="application/json,.json" onFile={(file) => void guard(async () => setPending(await previewBackup(file)), t('settings.backup.notBackup'))} />
            {extra}
          </Row>
          {pending ? (
            <Stack>
              <Text variant="bodyStrong">{pending.count ? t('settings.backup.confirm', { count: pending.count, device: pending.snapshot.deviceName || '?' }) : t('settings.backup.nothing')}</Text>
              <Row wrap>
                {pending.count ? (
                  <Button
                    label={t('settings.backup.merge')}
                    loading={busy}
                    onClick={() =>
                      void guard(async () => {
                        const n = await restoreBackup(pending);
                        setPending(null);
                        setMessage({ tone: 'success', text: t('settings.backup.done', { count: n }) });
                      }, t('settings.backup.restoreFailed'))
                    }
                  />
                ) : null}
                <Button kind="ghost" label={pending.count ? t('common.actions.cancel') : t('common.actions.done')} onClick={() => setPending(null)} />
              </Row>
            </Stack>
          ) : null}
          {message ? (
            <Text variant="small" tone={message.tone} role={message.tone === 'danger' ? 'alert' : 'status'}>
              {message.text}
            </Text>
          ) : null}
        </Stack>
      </Card>
    </Section>
  );
}
