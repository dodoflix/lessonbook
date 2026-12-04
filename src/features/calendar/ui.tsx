import type { CSSProperties } from 'react';

import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { type t as translate, useT } from '@/i18n';
import { Avatar, Button, Icon, Reveal, Text, identity } from '@/ui/kit';

import { endTimeOf, minutes, type Occurrence, type OccurrenceState, occurrenceState } from './occurrences';
import styles from './ui.module.css';

export interface Now {
  date: string;
  time: string;
}

type Format = ReturnType<typeof useFormat>;

/** "in 25m" / "now" / "ended 10m ago" for today's sessions; null otherwise. */
export function countdown(o: Occurrence, state: OccurrenceState, now: Now, t: typeof translate, f: Format): string | null {
  if (o.date !== now.date || !o.startTime) return null;
  const start = minutes(o.startTime);
  const at = minutes(now.time);
  if (state === 'upcoming') return t('calendar.countdown.in', { time: f.duration(Math.max(start - at, 1)) });
  if (state === 'now') return t('calendar.countdown.left', { time: f.duration(Math.max(start + o.durationMin - at, 1)) });
  if (state === 'checkin') return t('calendar.countdown.ended', { time: f.duration(Math.max(at - start - o.durationMin, 1)) });
  return null;
}

const STATE_ICON = { upcoming: 'clock', now: 'play-circle', checkin: 'help-circle', done: 'check-circle', no_show: 'user-x', cancelled: 'x-circle' } as const;

export function StateBadge({ state }: { state: OccurrenceState }) {
  const t = useT();
  return (
    <span className={`${styles.badge} ${styles[state]}`}>
      <Icon name={STATE_ICON[state]} size={13} />
      <Text variant="caption" color="inherit">
        {t(`calendar.state.${state}`)}
      </Text>
    </span>
  );
}

export function ConflictBadge() {
  const t = useT();
  return (
    <span className={`${styles.badge} ${styles.conflict}`} title={t('calendar.conflict.badgeA11y')}>
      <Icon name="alert-triangle" size={13} />
      <Text variant="caption" color="inherit">
        {t('calendar.conflict.badge')}
      </Text>
    </span>
  );
}

/** One session as a card tinted with its owner's colour; Complete is one tap once it has started. */
export function OccurrenceCard({
  occ,
  owner,
  now,
  conflict,
  index,
  onOpen,
  onComplete,
  onRestore,
}: {
  occ: Occurrence;
  owner: Owner;
  now: Now;
  conflict?: boolean;
  index?: number;
  onOpen: () => void;
  onComplete: () => void;
  onRestore: () => void;
}) {
  const t = useT();
  const f = useFormat();
  const state = occurrenceState(occ, now.date, now.time);
  const cancelled = state === 'cancelled';
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))}` : f.duration(occ.durationMin);
  const detail = occ.lesson
    ? [occ.lesson.status === 'done' ? null : t(`capture.status.${occ.lesson.status}`), occ.lesson.topic].filter(Boolean).join(' · ') || t('capture.today.logged')
    : [owner.subject, f.duration(occ.durationMin)].filter(Boolean).join(' · ');
  const note = countdown(occ, state, now, t, f);
  const pct = state === 'now' && occ.startTime ? Math.min(100, Math.max(0, ((minutes(now.time) - minutes(occ.startTime)) / occ.durationMin) * 100)) : 0;

  return (
    <Reveal index={index}>
      <article className={`${styles.card} ${cancelled ? styles.cancelledCard : ''}`} style={identity(owner.color)}>
        {/* The visible text is the button's name; the state (not always shown) is its description. */}
        <span id={`d-${occ.key}`} className="sr-only">
          {[when, t(`calendar.state.${state}`), conflict && t('calendar.conflict.badge')].filter(Boolean).join(', ')}
        </span>
        <button type="button" className={styles.main} aria-describedby={`d-${occ.key}`} onClick={onOpen}>
          <span aria-hidden>
            <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={48} group={owner.kind === 'group'} />
          </span>
          <span className={styles.info}>
            <Text variant="bodyStrong" lines={1} className={cancelled ? styles.struck : undefined}>
              {owner.name}
            </Text>
            <Text variant="label" tabular color="var(--id-fg)" lines={1}>
              {when}
            </Text>
            <Text variant="small" tone={occ.lesson && state === 'done' ? undefined : 'muted'} className={occ.lesson && state === 'done' ? styles.logged : undefined} lines={1}>
              {detail}
            </Text>
          </span>
          <span className={styles.side}>
            {state === 'upcoming' ? null : <StateBadge state={state} />}
            {conflict ? <ConflictBadge /> : null}
            {note ? (
              <Text variant="caption" tone="muted" tabular>
                {note}
              </Text>
            ) : null}
          </span>
        </button>
        {state === 'now' ? (
          <div role="progressbar" aria-label={t('calendar.state.now')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)} className={styles.progress}>
            <div style={{ '--pct': `${pct}%` } as CSSProperties} />
          </div>
        ) : null}
        {state === 'now' || state === 'checkin' ? (
          <Button kind="primary" icon="check" label={t('calendar.complete')} onClick={onComplete} />
        ) : cancelled && !occ.lesson ? (
          <Button kind="ghost" icon="rotate-ccw" label={t('calendar.restore')} onClick={onRestore} className={styles.restore} />
        ) : null}
      </article>
    </Reveal>
  );
}
