import { useEffect, useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { getMeta } from '@/db/db';
import { useT } from '@/i18n';
import { Button, Card, Divider, Field, Icon, type IconName, ListRow, Section, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { exportBackup, pickBackup, restoreBackup, type RestorePreview } from './backup';
import { builtInClientId, setCustomClientId } from './google';
import { connectFolder, connectGoogle, connectWebdav, disconnect, reconnect, syncNow } from './manager';
import { agoText, syncErrorText } from './messages';
import { useNow } from './SyncBadge';
import { useSyncStatus } from './status';
import { folderSupported } from './targets/folder';
import { SyncError } from './types';

export const REPO_URL = 'https://github.com/lessonbook/lessonbook';
const GUIDE_URL = `${REPO_URL}/blob/main/docs/sync.md`;

type Panel = null | 'google' | 'webdav';

/** Sync method rows (not connected) or the status card (connected). */
export function SyncSection() {
  const t = useT();
  const { c } = useTheme();
  const s = useSyncStatus();
  const now = useNow();
  const [panel, setPanel] = useState<Panel>(null);
  const [error, setError] = useState<SyncError | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof SyncError ? e : new SyncError('unknown', String(e)));
    }
  };

  if (s.kind !== 'none') {
    const target =
      s.kind === 'folder' ? t('settings.sync.target.folder', { name: s.detail }) : s.kind === 'webdav' ? t('settings.sync.target.webdav', { host: s.detail }) : t('settings.sync.target.gdrive');
    const icon: IconName = s.kind === 'folder' ? 'folder' : s.kind === 'webdav' ? 'server' : 'cloud';
    const problem = s.error ? syncErrorText(t, s.error, s.kind) : null;
    return (
      <Section title={t('settings.sync.title')}>
        <Card style={{ gap: space.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.md }}>
            <Icon name={icon} size={22} color={c.accent} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong">{t('settings.sync.syncingWith', { target })}</Text>
              {problem ? (
                <>
                  <Text variant="small" color={c.danger}>
                    {problem.message}
                  </Text>
                  <Text variant="small" color={c.muted}>
                    {problem.hint}
                  </Text>
                </>
              ) : (
                <Text variant="small" color={c.muted}>
                  {s.state === 'syncing'
                    ? t('settings.sync.syncing')
                    : s.lastSyncedAt
                      ? t('settings.sync.lastSynced', { ago: agoText(t, s.lastSyncedAt, now) })
                      : t('settings.sync.notYet')}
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
            {s.state === 'reconnect' ? (
              <Button kind="primary" icon="link" label={t(s.kind === 'folder' ? 'settings.sync.reconnectFolder' : s.kind === 'gdrive' ? 'settings.sync.reconnectGoogle' : 'settings.sync.enterAgain')} onPress={() => run(reconnect)} />
            ) : (
              <Button kind="primary" icon="refresh-cw" label={t('settings.sync.syncNow')} loading={s.state === 'syncing'} onPress={() => syncNow()} />
            )}
            <Button kind="ghost" label={t('settings.sync.stop')} onPress={() => disconnect()} />
          </View>
          {error ? (
            <Text variant="small" color={c.danger}>
              {syncErrorText(t, error.code, s.kind).message}
            </Text>
          ) : null}
        </Card>
      </Section>
    );
  }

  const toggle = (p: Exclude<Panel, null>) => {
    setError(null);
    setPanel(panel === p ? null : p);
  };

  return (
    <Section title={t('settings.sync.title')}>
      <Card padded={false} style={{ padding: space.xs }}>
        <ListRow
          title={t('settings.sync.local.title')}
          subtitle={t('settings.sync.local.body')}
          leading={<Icon name="smartphone" size={22} color={c.muted} />}
          trailing={<Icon name="check" size={20} color={c.accent} />}
          selected
        />
        <Divider />
        <ListRow
          title={t('settings.sync.folder.title')}
          subtitle={folderSupported ? t('settings.sync.folder.body') : t('settings.sync.folder.unsupported')}
          leading={<Icon name="folder" size={22} color={folderSupported ? c.text : c.faint} />}
          onPress={folderSupported ? () => run(connectFolder) : undefined}
          chevron={folderSupported}
        />
        <Divider />
        <ListRow
          title={t('settings.sync.gdrive.title')}
          subtitle={t('settings.sync.gdrive.body')}
          leading={<Icon name="cloud" size={22} />}
          onPress={() => toggle('google')}
          chevron
        />
        {panel === 'google' ? <GooglePanel onError={setError} /> : null}
        <Divider />
        <ListRow
          title={t('settings.sync.webdav.title')}
          subtitle={t('settings.sync.webdav.body')}
          leading={<Icon name="server" size={22} />}
          onPress={() => toggle('webdav')}
          chevron
        />
        {panel === 'webdav' ? <WebDavPanel onError={setError} /> : null}
      </Card>
      {error ? (
        <View style={{ marginTop: space.sm, gap: 2 }}>
          <Text variant="small" color={c.danger}>
            {syncErrorText(t, error.code, panel === 'webdav' ? 'webdav' : 'none').message}
          </Text>
          <Text variant="small" color={c.muted}>
            {syncErrorText(t, error.code, panel === 'webdav' ? 'webdav' : 'none').hint}
          </Text>
        </View>
      ) : null}
    </Section>
  );
}

function GooglePanel({ onError }: { onError: (e: SyncError | null) => void }) {
  const t = useT();
  const [clientId, setClientId] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    getMeta('google_client_id').then((v) => setClientId(v ?? ''));
  }, []);
  const ready = !!clientId.trim() || !!builtInClientId;
  return (
    <View style={{ padding: space.md, gap: space.md }}>
      <Field
        label={builtInClientId ? t('settings.sync.gdrive.clientIdOptional') : t('settings.sync.gdrive.clientId')}
        hint={t('settings.sync.gdrive.clientIdHint')}
        value={clientId}
        onChangeText={setClientId}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="123456789-abc.apps.googleusercontent.com"
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button
          kind="primary"
          label={t('settings.sync.gdrive.connect')}
          disabled={!ready}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            onError(null);
            try {
              await setCustomClientId(clientId);
              await connectGoogle();
            } catch (e) {
              onError(e instanceof SyncError ? e : new SyncError('unknown', String(e)));
            } finally {
              setBusy(false);
            }
          }}
        />
        <Button kind="ghost" icon="external-link" label={t('settings.sync.gdrive.howTo')} onPress={() => Linking.openURL(`${GUIDE_URL}#google-drive`)} />
      </View>
    </View>
  );
}

function WebDavPanel({ onError }: { onError: (e: SyncError | null) => void }) {
  const t = useT();
  const [url, setUrl] = useState('');
  const [user, setUser] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const common = { autoCapitalize: 'none', autoCorrect: false } as const;
  return (
    <View style={{ padding: space.md, gap: space.md }}>
      <Field label={t('settings.sync.webdav.url')} value={url} onChangeText={setUrl} keyboardType="url" placeholder="https://cloud.example.com/remote.php/dav/files/you" {...common} />
      <Field label={t('settings.sync.webdav.user')} value={user} onChangeText={setUser} textContentType="username" {...common} />
      <Field
        label={t('settings.sync.webdav.password')}
        hint={Platform.OS === 'web' ? t('settings.sync.webdav.passwordHintWeb') : t('settings.sync.webdav.passwordHint')}
        value={password}
        onChangeText={setPassword}
        secureTextEntry
        textContentType="password"
        {...common}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
        <Button
          kind="primary"
          label={t('settings.sync.webdav.connect')}
          disabled={!url.trim() || !user.trim()}
          loading={busy}
          onPress={async () => {
            setBusy(true);
            onError(null);
            try {
              await connectWebdav(url, user.trim(), password);
            } catch (e) {
              onError(e instanceof SyncError ? e : new SyncError(e instanceof TypeError ? 'server' : 'unknown', String(e)));
            } finally {
              setBusy(false);
            }
          }}
        />
        <Button kind="ghost" icon="external-link" label={t('settings.sync.webdav.howTo')} onPress={() => Linking.openURL(`${GUIDE_URL}#webdav`)} />
      </View>
    </View>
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
            <Divider />
            <Text variant="bodyStrong">
              {pending.count
                ? t('settings.backup.confirm', { count: pending.count, device: pending.snapshot.deviceName || '?' })
                : t('settings.backup.nothing')}
            </Text>
            {pending.count ? <Text variant="small" color={c.muted}>{t('settings.backup.safe')}</Text> : null}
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
