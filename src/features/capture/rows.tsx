import { View } from 'react-native';

import type { Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Avatar, Button, Icon, ListRow, Text } from '@/ui/kit';
import { PressableScale } from '@/ui/motion';
import { radius, space, useTheme } from '@/ui/theme';

import { type OccurrenceState, occurrenceState } from '@/features/calendar/occurrences';
import { countdown, type Now } from '@/features/calendar/ui';

import type { Owner } from './data';
import type { AgendaItem } from './schedule';

/** Session (or unscheduled lesson) on Today: one-tap Complete once it started, ✓ with the topic once logged. */
export function AgendaRow({ item, owner, lastTopic, now, onPress, onComplete }: { item: AgendaItem; owner: Owner; lastTopic?: string; now: Now; onPress: () => void; onComplete: () => void }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { lesson, occurrence } = item;
  const state: OccurrenceState = occurrence ? occurrenceState(occurrence, now.date, now.time) : lesson!.status;
  const cancelled = state === 'cancelled';
  const when = [item.time ? f.time(item.time) : null, f.duration(item.durationMin)].filter(Boolean).join(' · ');
  const note = occurrence ? countdown(occurrence, state, now, t, f) : null;
  const detail = lesson
    ? [lesson.status === 'done' ? null : t(`capture.status.${lesson.status}`), lesson.topic].filter(Boolean).join(' · ') || t('capture.today.logged')
    : cancelled
      ? null
      : [state === 'checkin' ? t('calendar.state.checkin') : note, lastTopic ? t('capture.today.last', { topic: lastTopic }) : null].filter(Boolean).join(' · ') || null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.md }}>
      <PressableScale
        scaleTo={0.985}
        accessibilityRole="button"
        accessibilityLabel={t(lesson ? 'capture.today.editA11y' : 'capture.today.logA11y', { name: owner.name })}
        onPress={onPress}
        style={({ hovered, pressed }) => [{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingLeft: space.md, paddingVertical: space.sm, borderRadius: radius.md, opacity: cancelled ? 0.65 : 1 }, (hovered || pressed) && { backgroundColor: c.surfaceAlt }]}>
        <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={40} group={owner.kind === 'group'} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1} style={cancelled ? { textDecorationLine: 'line-through' } : undefined}>
            {owner.name}
          </Text>
          <Text variant="small" color={c.muted} tabular numberOfLines={1}>
            {when}
          </Text>
          {detail ? (
            <Text variant="small" color={state === 'done' ? c.success : state === 'checkin' || state === 'no_show' ? c.warning : c.muted} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </PressableScale>
      {state === 'now' || state === 'checkin' ? (
        <Button kind="primary" label={t('calendar.complete')} onPress={onComplete} />
      ) : state === 'done' ? (
        <Icon name="check-circle" size={24} color={c.success} />
      ) : state === 'no_show' ? (
        <Icon name="user-x" size={22} color={c.warning} />
      ) : cancelled ? (
        <Icon name="x-circle" size={22} color={c.danger} />
      ) : null}
    </View>
  );
}

/** A logged lesson in the recent list. */
export function LessonRow({ lesson, owner, onPress }: { lesson: Lesson; owner: Owner; onPress: () => void }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const topic = lesson.topic || t('capture.today.noTopic');
  return (
    <ListRow
      title={owner.name}
      subtitle={lesson.status === 'done' ? topic : `${t(`capture.status.${lesson.status}`)} · ${topic}`}
      leading={<Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} group={owner.kind === 'group'} />}
      trailing={
        <Text variant="small" color={c.muted} tabular>
          {f.duration(lesson.duration_min)}
        </Text>
      }
      onPress={onPress}
    />
  );
}
