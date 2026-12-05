import { useFormat } from '@/domain/format';
import { endTimeOf, type Occurrence, occurrenceState } from '@/features/calendar/occurrences';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Button, Icon, Section, Text, identity } from '@/ui/kit';

import { countdown, type Now } from '@/features/calendar/ui';
import type { Owner } from './data';
import styles from './UpNext.module.css';
import { openLog } from './util';

/**
 * Today's focus: the session in progress / awaiting check-in / next up, with where the last lesson
 * stopped. Once it has started it offers Complete / Cancel.
 */
export function UpNext({ occ, owner, lastTopic, now }: { occ: Occurrence; owner: Owner; lastTopic?: string; now: Now }) {
  const t = useT();
  const f = useFormat();
  const state = occurrenceState(occ, now.date, now.time);
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))}` : f.duration(occ.durationMin);
  const note = countdown(occ, state, now, t, f);
  const session = new URLSearchParams({ key: occ.key, date: occ.date });

  return (
    <Section title={t(state === 'upcoming' ? 'calendar.upNext.title' : `calendar.upNext.${state === 'checkin' ? 'checkin' : 'now'}`)} icon="clock" tint="today">
      <div className={styles.card} style={identity(owner.color)}>
        <button type="button" className={styles.who} onClick={() => openModal(`/session?${session}`)}>
          <span className={styles.deco} aria-hidden>
            <OwnerAvatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={64} group={owner.kind === 'group'} />
          </span>
          <span className={styles.text}>
            <Text variant="heading" as="span" lines={1}>
              {owner.name}
            </Text>
            <Text variant="label" tabular className={styles.fg}>
              {when}
            </Text>
            {note ? (
              <Text variant="bodyStrong" tabular className={styles.fg}>
                {note}
              </Text>
            ) : null}
          </span>
          {state === 'upcoming' ? (
            <span className={styles.chev}>
              <Icon name="chevron-right" size={20} />
            </span>
          ) : null}
        </button>
        {lastTopic ? (
          <Text variant="small" tone="muted" lines={1}>
            {t('capture.today.last', { topic: lastTopic })}
          </Text>
        ) : null}
        {state === 'upcoming' ? null : (
          <div className={styles.actions}>
            <Button kind="primary" size="lg" icon="check" label={t('calendar.complete')} onClick={() => openLog({ eventKey: occ.key, date: occ.date })} />
            <Button size="lg" icon="x-circle" label={t('calendar.session.cancel')} onClick={() => openModal(`/session?${new URLSearchParams({ key: occ.key, date: occ.date, mode: 'cancel' })}`)} />
          </div>
        )}
      </div>
    </Section>
  );
}
