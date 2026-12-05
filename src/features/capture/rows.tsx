import { useId } from 'react';

import type { Lesson } from '@/db/schema';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { type OccurrenceState, occurrenceState } from '@/features/calendar/occurrences';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Button, Icon, ListRow, Text, type Tone } from '@/ui/kit';

import { countdown, type Now } from '@/features/calendar/ui';
import type { Owner } from './data';
import styles from './rows.module.css';
import type { AgendaItem } from './schedule';

// Decorative: the name is right next to it.
const avatarOf = (o: Owner, size?: number) => (
  <span className={styles.deco} aria-hidden>
    <OwnerAvatar name={o.name} avatar={o.avatar} seed={o.id} color={o.color} size={size} group={o.kind === 'group'} />
  </span>
);

/** Session (or unscheduled lesson) on Today: one-tap Complete once it started, ✓ with the topic once logged. */
export function AgendaRow({ item, owner, now, onOpen, onComplete }: { item: AgendaItem; owner: Owner; now: Now; onOpen: () => void; onComplete: () => void }) {
  const t = useT();
  const f = useFormat();
  const hint = useId();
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
    <div className={styles.agenda}>
      <button type="button" className={[styles.main, cancelled && styles.cancelled].filter(Boolean).join(' ')} aria-describedby={hint} onClick={onOpen}>
        {avatarOf(owner, 40)}
        <span className={styles.text}>
          <Text variant="bodyStrong" lines={1} className={cancelled ? styles.struck : undefined}>
            {owner.name}
          </Text>
          <Text variant="small" tone="muted" tabular lines={1}>
            {when}
          </Text>
          {detail ? (
            <Text variant="small" tone={tone} lines={1}>
              {detail}
            </Text>
          ) : null}
        </span>
      </button>
      <span id={hint} className="sr-only">
        {t(lesson ? 'capture.today.editA11y' : 'capture.today.logA11y', { name: owner.name })}
      </span>
      {state === 'now' || state === 'checkin' ? (
        <Button kind="primary" label={t('calendar.complete')} onClick={onComplete} />
      ) : state === 'done' ? (
        <span className={`${styles.state} ${styles.done}`}>
          <Icon name="check-circle" size={24} />
        </span>
      ) : state === 'no_show' ? (
        <span className={`${styles.state} ${styles.warn}`}>
          <Icon name="user-x" size={22} />
        </span>
      ) : cancelled ? (
        <span className={`${styles.state} ${styles.bad}`}>
          <Icon name="x-circle" size={22} />
        </span>
      ) : null}
    </div>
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
