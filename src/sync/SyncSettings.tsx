import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { getMeta } from '@/db/db';
import { useT } from '@/i18n';
import { Button, Card, Field, Icon, ListRow, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { exportBackup, pickBackup, restoreBackup, type RestorePreview } from './backup';
import { builtInClientId, setCustomClientId } from './google';
import { connectGoogle, disconnectGoogle, syncNow } from './manager';
import { agoText, syncErrorText } from './messages';
import { useNow } from './SyncBadge';
import { useSyncState } from './status';

export const REPO_URL = 'https://github.com/dodoflix/lessonbook';
const GUIDE_URL = `${REPO_URL}/blob/main/docs/sync.md`;

/** Connect with one tap, or show the connection and its status. */
export function SyncSection() {
  const t = useT();
  const { c } = useTheme();
  const s = useSyncState();
  const now = useNow();
  const [advanced, setAdvanced] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null); // null = still loading
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    getMeta('google_client_id').then((v) => setClientId(v ?? ''));
  }, []);
  // Builds without a built-in Google ID cannot connect until the teacher pastes their own.
  const needsOwnId = !builtInClientId && clientId !== null && !clientId.trim();

  const connect = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await setCustomClientId(clientId ?? '');
      await connectGoogle();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  if (s.connected) {
    const problem = s.error ? syncErrorText(t, s.error) : null;
    return (
      <Section title={t('settings.sync.title')}>
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
            <Icon name="cloud" size={22} color={c.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{t('settings.sync.connected')}</Text>
              {s.account ? (
                <Text variant="small" color={c.muted}>
                  {s.account}
                </Text>
              ) : null}
              {problem ? (
                <>
                  <Text variant="small" color={s.state === 'offline' ? c.muted : c.danger}>
                    {problem.message}
                  </Text>
                  <Text variant="small" color={c.muted}>
                    {problem.hint}
                  </Text>
                </>
              ) : (
                <Text variant="small" color={c.muted}>
                  {s.state === 'syncing' ? t('settings.sync.syncing') : s.lastSyncedAt ? t('settings.sync.lastSynced', { ago: agoText(t, s.lastSyncedAt, now) }) : t('settings.sync.notYet')}
                </Text>
              )}
              {s.skipped > 0 ? (
                <Text variant="small" color={c.warning}>
                  {t('settings.sync.skipped', { count: s.skipped })}
                </Text>
              ) : null}
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            {s.needsSignIn ? (
              <Button kind="primary" icon="log-in" label={t('settings.sync.signInAgain')} loading={busy} onPress={connect} />
            ) : (
              <Button kind="primary" icon="refresh-cw" label={t('settings.sync.syncNow')} loading={s.state === 'syncing'} onPress={() => syncNow()} />
            )}
            <Button kind="ghost" label={t('settings.sync.disconnect')} onPress={() => disconnectGoogle()} />
          </View>
        </Card>
      </Section>
    );
  }

  return (
    <Section title={t('settings.sync.title')}>
      <Card style={{ gap: space.md }}>
        <Text color={c.muted}>{t('settings.sync.pitch')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button kind="primary" icon="cloud" label={t('settings.sync.connect')} loading={busy} disabled={needsOwnId} onPress={connect} />
        </View>
        {failed ? (
          <Text variant="small" color={c.danger}>
            {t('settings.sync.connectFailed')}
          </Text>
        ) : null}
        <Text variant="small" color={c.muted}>
          {t('settings.sync.local')}
        </Text>
        <ListRow
          title={t('settings.sync.advanced')}
          leading={<Icon name="sliders" size={20} color={c.muted} />}
          trailing={<Icon name={advanced || needsOwnId ? 'chevron-up' : 'chevron-down'} size={18} color={c.faint} />}
          onPress={() => setAdvanced(!advanced)}
        />
        {advanced || needsOwnId ? (
          <View style={{ gap: space.md }}>
            <Field
              label={builtInClientId ? t('settings.sync.clientIdOptional') : t('settings.sync.clientId')}
              hint={needsOwnId ? t('settings.sync.clientIdRequired') : t('settings.sync.clientIdHint')}
              value={clientId ?? ''}
              onChangeText={setClientId}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder="123456789-abc.apps.googleusercontent.com"
            />
            <View style={{ flexDirection: 'row' }}>
              <Button kind="ghost" icon="external-link" label={t('settings.sync.howTo')} onPress={() => Linking.openURL(`${GUIDE_URL}#google-drive`)} />
            </View>
          </View>
        ) : null}
      </Card>
    </Section>
  );
}

type Message = { tone: 'ok' | 'error'; text: string };

/** Export / restore a backup file. */
export function BackupSection() {
  const t = useT();
  const { c } = useTheme();
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<RestorePreview | null>(null);
  const [message, setMessage] = useState<Message | null>(null);

  const guard = async (fn: () => Promise<void>, failed: string) => {
    setBusy(true);
    setMessage(null);
    try {
      await fn();
    } catch {
      setMessage({ tone: 'error', text: failed });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section title={t('settings.backup.title')}>
      <Card style={{ gap: space.md }}>
        <Text color={c.muted}>{t('settings.backup.body')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button icon={Platform.OS === 'web' ? 'download' : 'share'} label={t('settings.backup.export')} disabled={busy} onPress={() => guard(() => exportBackup(t('settings.backup.shareTitle')), t('settings.backup.exportFailed'))} />
          <Button
            icon="upload"
            label={t('settings.backup.restore')}
            disabled={busy}
            onPress={() =>
              guard(async () => {
                const p = await pickBackup();
                if (p) setPending(p);
              }, t('settings.backup.notBackup'))
            }
          />
        </View>
        {pending ? (
          <View style={{ gap: space.sm }}>
            <Text variant="bodyStrong">
              {pending.count ? t('settings.backup.confirm', { count: pending.count, device: pending.snapshot.deviceName || '?' }) : t('settings.backup.nothing')}
            </Text>
            {pending.count ? (
              <Text variant="small" color={c.muted}>
                {t('settings.backup.safe')}
              </Text>
            ) : null}
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {pending.count ? (
                <Button
                  kind="primary"
                  label={t('settings.backup.merge')}
                  loading={busy}
                  onPress={() =>
                    guard(async () => {
                      const n = await restoreBackup(pending);
                      setPending(null);
                      setMessage({ tone: 'ok', text: t('settings.backup.done', { count: n }) });
                    }, t('settings.backup.restoreFailed'))
                  }
                />
              ) : null}
              <Button kind="ghost" label={pending.count ? t('common.actions.cancel') : t('common.actions.done')} onPress={() => setPending(null)} />
            </View>
          </View>
        ) : null}
        {message ? (
          <Text variant="small" color={message.tone === 'ok' ? c.success : c.danger}>
            {message.text}
          </Text>
        ) : null}
      </Card>
    </Section>
  );
}
