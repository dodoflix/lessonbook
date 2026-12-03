import { Pressable, View } from 'react-native';

import type { Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { Avatar, Button, Icon, ListRow, type PressState, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import type { Owner } from './data';
import type { AgendaItem } from './schedule';

/** Scheduled slot (or unscheduled lesson) on Today: one-tap Log, or ✓ with the topic once logged. */
export function AgendaRow({ item, owner, lastTopic, onPress }: { item: AgendaItem; owner: Owner; lastTopic?: string; onPress: () => void }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { lesson } = item;
  const when = [item.time ? f.time(item.time) : null, f.duration(item.durationMin)].filter(Boolean).join(' · ');
  const detail = lesson
    ? [lesson.status === 'done' ? null : t(`capture.status.${lesson.status}`), lesson.topic].filter(Boolean).join(' · ') || t('capture.today.logged')
    : lastTopic
      ? t('capture.today.last', { topic: lastTopic })
      : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, paddingRight: space.md }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(lesson ? 'capture.today.editA11y' : 'capture.today.logA11y', { name: owner.name })}
        onPress={onPress}
        style={(s) => {
          const { pressed, hovered } = s as PressState;
          return [{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 68, paddingLeft: space.md, paddingVertical: space.sm, borderRadius: radius.md }, (hovered || pressed) && { backgroundColor: c.surfaceAlt }];
        }}>
        <Avatar name={owner.name} color={owner.color} size={40} group={owner.kind === 'group'} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {owner.name}
          </Text>
          <Text variant="small" color={c.muted} tabular numberOfLines={1}>
            {when}
          </Text>
          {detail ? (
            <Text variant="small" color={lesson ? c.success : c.muted} numberOfLines={1}>
              {detail}
            </Text>
          ) : null}
        </View>
      </Pressable>
      {lesson ? <Icon name="check-circle" size={22} color={c.success} /> : <Button kind="primary" label={t('capture.today.log')} onPress={onPress} />}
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
      leading={<Avatar name={owner.name} color={owner.color} group={owner.kind === 'group'} />}
      trailing={
        <Text variant="small" color={c.muted} tabular>
          {f.duration(lesson.duration_min)}
        </Text>
      }
      onPress={onPress}
    />
  );
}
