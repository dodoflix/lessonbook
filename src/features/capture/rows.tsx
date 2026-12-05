import type { Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { type OccurrenceState, occurrenceState } from '@/features/calendar/occurrences';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { useT } from '@/i18n';
import { AgendaRow, ListRow, Text, type Tone } from '@/ui/kit';

import { countdown, type Now } from '@/features/calendar/ui';
import type { Owner } from './data';
import type { AgendaItem } from './schedule';

// Decorative: the name is right next to it (an empty name makes the avatar aria-hidden).
const avatarOf = (o: Owner, size?: number) => <OwnerAvatar name="" avatar={o.avatar} seed={o.id} color={o.color} size={size} group={o.kind === 'group'} />;

/** Session (or unscheduled lesson) on Today: one-tap Complete once it started, ✓ with the topic once logged. */
export function AgendaItemRow({ item, owner, now, onOpen, onComplete }: { item: AgendaItem; owner: Owner; now: Now; onOpen: () => void; onComplete: () => void }) {
  const t = useT();
  const f = useFormat();
  const { lesson, occurrence } = item;
  const state: OccurrenceState = occurrence ? occurrenceState(occurrence, now.date, now.time) : lesson!.status;
  const cancelled = state === 'cancelled';
  const when = [item.time ? f.time(item.time) : null, f.duration(item.durationMin)].filter(Boolean).join(' · ');
  const note = occurrence && state !== 'upcoming' ? countdown(occurrence, state, now, t, f) : null; // the Up next card already counts down
  const detail = lesson
    ? [lesson.status === 'done' ? null : t(`capture.status.${lesson.status}`), lesson.topic].filter(Boolean).join(' · ') || t('capture.today.logged')
    : cancelled
      ? null
      : state === 'checkin'
        ? t('calendar.state.checkin')
        : note;
  const tone: Tone = state === 'done' ? 'success' : state === 'checkin' || state === 'no_show' ? 'warning' : 'muted';
  return (
    <AgendaRow
      title={owner.name}
      meta={when}
      detail={detail ?? undefined}
      detailTone={tone}
      leading={avatarOf(owner, 40)}
      hint={t(lesson ? 'capture.today.editA11y' : 'capture.today.logA11y', { name: owner.name })}
      onOpen={onOpen}
      cancelled={cancelled}
      glyph={state === 'done' ? 'done' : state === 'no_show' ? 'warning' : cancelled ? 'cancelled' : undefined}
      action={state === 'now' || state === 'checkin' ? { label: t('calendar.complete'), onClick: onComplete } : undefined}
    />
  );
}

/** A logged lesson in the recent list. */
export function LessonRow({ lesson, owner, index, onOpen }: { lesson: Lesson; owner: Owner; index?: number; onOpen: () => void }) {
  const t = useT();
  const f = useFormat();
  const subtitle = [lesson.status === 'done' ? null : t(`capture.status.${lesson.status}`), lesson.topic].filter(Boolean).join(' · ') || undefined;
  return (
    <ListRow
      title={owner.name}
      subtitle={subtitle}
      leading={avatarOf(owner)}
      trailing={
        <Text variant="small" tone="muted" tabular>
          {f.duration(lesson.duration_min)}
        </Text>
      }
      index={index}
      onClick={onOpen}
    />
  );
}
