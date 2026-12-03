import { useState } from 'react';
import { Linking, Platform, View } from 'react-native';

import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Button, Card, Chip, Icon, Section, Segmented, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { usePermission } from './permission';
import { usePrefs } from './prefs';
import { askPermission, sendTest, updatePrefs } from './scheduler';
import { BEFORE_OPTIONS } from './types';

const wrap = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const;

/** Settings → Reminders: pre-class lead time, post-class check-in, notification permission, test. */
export function ReminderSettings() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const prefs = usePrefs();
  const permission = usePermission();
  const [tested, setTested] = useState(false);
  const web = Platform.OS === 'web';
  const granted = permission.status === 'granted';
  const blocked = permission.status === 'denied';

  const status = granted
    ? t('reminders.settings.granted')
    : permission.status === 'unsupported'
      ? t('reminders.settings.unsupported')
      : blocked
        ? t(web ? 'reminders.settings.deniedWeb' : 'reminders.settings.denied')
        : t('reminders.settings.undetermined');

  return (
    <Section title={t('reminders.settings.title')}>
      <Card style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted}>
            {t('reminders.settings.before')}
          </Text>
          <View style={wrap}>
            {BEFORE_OPTIONS.map((m) => (
              <Chip key={m} label={m ? f.duration(m) : t('reminders.settings.off')} selected={m === prefs.before} onPress={() => updatePrefs({ before: m })} />
            ))}
          </View>
        </View>

        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted}>
            {t('reminders.settings.checkIn')}
          </Text>
          <Segmented<'on' | 'off'>
            value={prefs.checkIn ? 'on' : 'off'}
            options={[
              { value: 'on', label: t('reminders.settings.on') },
              { value: 'off', label: t('reminders.settings.off') },
            ]}
            onChange={(v) => updatePrefs({ checkIn: v === 'on' })}
          />
          <Text variant="small" color={c.muted}>
            {t('reminders.settings.checkInHint')}
          </Text>
        </View>

        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
            <Icon name={granted ? 'check-circle' : 'bell-off'} size={20} color={granted ? c.success : c.muted} />
            <Text style={{ flex: 1 }}>{status}</Text>
          </View>
          {web ? (
            <Text variant="small" color={c.muted}>
              {t('reminders.settings.webNote')}
            </Text>
          ) : null}
          <View style={wrap}>
            {permission.status === 'undetermined' || (blocked && permission.canAskAgain) ? (
              <Button kind="primary" icon="bell" label={t('reminders.settings.allow')} onPress={askPermission} />
            ) : blocked && !web ? (
              <Button icon="settings" label={t('reminders.settings.openSettings')} onPress={() => Linking.openSettings()} />
            ) : null}
            <Button
              icon="send"
              label={t('reminders.settings.test')}
              disabled={blocked && !web}
              onPress={async () => {
                await sendTest();
                setTested(true);
              }}
            />
          </View>
          {tested ? (
            <Text variant="small" color={c.success}>
              {t('reminders.settings.testSent')}
            </Text>
          ) : null}
        </View>
      </Card>
    </Section>
  );
}
