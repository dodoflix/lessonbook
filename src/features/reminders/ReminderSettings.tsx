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

/** Settings → Reminders: lead time and a check-in toggle; permission shows up only while it is missing. */
export function ReminderSettings() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const prefs = usePrefs();
  const permission = usePermission();
  const [tested, setTested] = useState(false);
  const web = Platform.OS === 'web';
  const blocked = permission.status === 'denied';
  const canAsk = permission.status === 'undetermined' || (blocked && permission.canAskAgain);
  const note =
    permission.status === 'unsupported' ? t('reminders.settings.unsupported') : blocked && !canAsk ? t(web ? 'reminders.settings.deniedWeb' : 'reminders.settings.denied') : null;

  return (
    <Section
      title={t('reminders.settings.title')}
      action={
        <Button
          kind="ghost"
          icon="send"
          label={t('reminders.settings.test')}
          disabled={blocked && !web}
          onPress={async () => {
            await sendTest();
            setTested(true);
          }}
        />
      }>
      <Card style={{ gap: space.lg }}>
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted}>
            {t('reminders.settings.before')}
          </Text>
          <Segmented<string>
            value={String(prefs.before)}
            options={BEFORE_OPTIONS.map((m) => ({ value: String(m), label: m ? f.duration(m) : t('reminders.settings.off') }))}
            onChange={(v) => updatePrefs({ before: BEFORE_OPTIONS.find((m) => String(m) === v)! })}
          />
        </View>

        <View style={{ alignSelf: 'flex-start' }}>
          <Chip icon={prefs.checkIn ? 'check' : undefined} label={t('reminders.settings.checkIn')} selected={prefs.checkIn} onPress={() => updatePrefs({ checkIn: !prefs.checkIn })} />
        </View>

        {canAsk ? <Button kind="primary" icon="bell" label={t('reminders.settings.allow')} onPress={askPermission} /> : null}
        {blocked && !canAsk && !web ? <Button icon="settings" label={t('reminders.settings.openSettings')} onPress={() => Linking.openSettings()} /> : null}
        {note ? (
          <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
            <Icon name="bell-off" size={18} color={c.muted} />
            <Text variant="small" color={c.muted} style={{ flex: 1 }}>
              {note}
            </Text>
          </View>
        ) : null}
        {tested ? (
          <Text variant="small" color={c.success}>
            {t('reminders.settings.testSent')}
          </Text>
        ) : null}
      </Card>
    </Section>
  );
}
