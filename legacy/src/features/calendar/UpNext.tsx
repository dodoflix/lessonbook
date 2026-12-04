import { router } from 'expo-router';
import { View } from 'react-native';

import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { useT } from '@/i18n';
import { Avatar, Button, Icon, Section, Text } from '@/ui/kit';
import { PressableScale } from '@/ui/motion';
import { radius, space, useTheme } from '@/ui/theme';

import { endTimeOf, type Occurrence, occurrenceState } from './occurrences';
import { countdown, type Now } from './ui';

/**
 * Today's focus: the session in progress / awaiting check-in / next up, with where the last lesson
 * stopped. Once it is over it offers Complete / Cancel.
 */
export function UpNext({ occ, owner, lastTopic, now }: { occ: Occurrence; owner: Owner; lastTopic?: string; now: Now }) {
  const t = useT();
  const f = useFormat();
  const { c, palette } = useTheme();
  const p = palette[owner.color % palette.length];
  const state = occurrenceState(occ, now.date, now.time);
  const over = state === 'checkin';
  const open = () => router.push({ pathname: '/session', params: { key: occ.key, date: occ.date } });
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))}` : f.duration(occ.durationMin);
  const note = countdown(occ, state, now, t, f);

  return (
    <Section title={t('calendar.upNext.title')} icon="clock" tint="calendar" style={{ marginTop: space.lg }}>
      <View style={{ backgroundColor: p.bg, borderRadius: radius.lg, padding: space.lg, gap: space.md }}>
        <PressableScale scaleTo={0.99} accessibilityRole="button" accessibilityLabel={`${owner.name}, ${when}`} onPress={open} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
          <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={64} group={owner.kind === 'group'} />
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            <Text variant="heading" numberOfLines={1}>
              {owner.name}
            </Text>
            <Text variant="label" tabular color={p.fg}>
              {when}
            </Text>
            {note ? (
              <Text variant="bodyStrong" color={over ? c.warning : p.fg} tabular>
                {note}
              </Text>
            ) : null}
          </View>
          {state === 'upcoming' ? <Icon name="chevron-right" size={20} color={p.fg} /> : null}
        </PressableScale>
        {lastTopic ? (
          <Text variant="small" color={c.muted} numberOfLines={1}>
            {t('capture.today.last', { topic: lastTopic })}
          </Text>
        ) : null}
        {state === 'upcoming' ? null : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Button kind="primary" size="lg" icon="check" label={t('calendar.complete')} onPress={() => router.push({ pathname: '/log', params: { eventKey: occ.key, date: occ.date } })} />
            <Button size="lg" icon="x-circle" label={t('calendar.session.cancel')} onPress={() => router.push({ pathname: '/session', params: { key: occ.key, date: occ.date, mode: 'cancel' } })} />
          </View>
        )}
      </View>
    </Section>
  );
}
