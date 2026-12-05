import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { type t as translate, useT } from '@/i18n';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Badge, type BadgeTone, type IconName, SessionCard } from '@/ui/kit';

import { endTimeOf, minutes, type Occurrence, type OccurrenceState, occurrenceState } from './occurrences';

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

const STATE: Record<OccurrenceState, { icon: IconName; tone: BadgeTone }> = {
  upcoming: { icon: 'clock', tone: 'neutral' },
  now: { icon: 'play-circle', tone: 'strong' },
  checkin: { icon: 'help-circle', tone: 'warning' },
  done: { icon: 'check-circle', tone: 'success' },
  no_show: { icon: 'user-x', tone: 'warning' },
  cancelled: { icon: 'x-circle', tone: 'danger' },
};

export function StateBadge({ state }: { state: OccurrenceState }) {
  const t = useT();
  return <Badge label={t(`calendar.state.${state}`)} icon={STATE[state].icon} tone={STATE[state].tone} />;
}

export function ConflictBadge() {
  const t = useT();
  return <Badge label={t('calendar.conflict.badge')} icon="alert-triangle" tone="warning" title={t('calendar.conflict.badgeA11y')} />;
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
  const pct = state === 'now' && occ.startTime ? Math.min(100, Math.max(0, ((minutes(now.time) - minutes(occ.startTime)) / occ.durationMin) * 100)) : 0;

  return (
    <SessionCard
      id={occ.key}
      index={index}
      color={owner.color}
      avatar={<OwnerAvatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={48} group={owner.kind === 'group'} />}
      title={owner.name}
      when={when}
      detail={detail}
      logged={!!occ.lesson && state === 'done'}
      dimmed={cancelled}
      badges={
        <>
          {state === 'upcoming' ? null : <StateBadge state={state} />}
          {conflict ? <ConflictBadge /> : null}
          {owner.archived ? <Badge label={t('people.archived')} /> : null}
        </>
      }
      note={countdown(occ, state, now, t, f)}
      progress={state === 'now' ? { ratio: pct / 100, label: t('calendar.state.now') } : undefined}
      action={
        state === 'now' || state === 'checkin'
          ? { kind: 'primary', icon: 'check', label: t('calendar.complete'), onPress: onComplete }
          : cancelled && !occ.lesson
            ? { kind: 'ghost', icon: 'rotate-ccw', label: t('calendar.restore'), onPress: onRestore }
            : undefined
      }
      description={[when, t(`calendar.state.${state}`), conflict && t('calendar.conflict.badge')].filter(Boolean).join(', ')}
      onOpen={onOpen}
    />
  );
}
