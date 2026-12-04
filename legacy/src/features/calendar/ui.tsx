import type { ReactNode } from 'react';
import { View } from 'react-native';

import { useFormat } from '@/domain/format';
import type { Owner } from '@/features/capture/data';
import { type t as translate, useT } from '@/i18n';
import { Avatar, Button, Icon, Text } from '@/ui/kit';
import { PressableScale, Reveal } from '@/ui/motion';
import { radius, space, useTheme } from '@/ui/theme';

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

const STATE_ICON = { upcoming: 'clock', now: 'play-circle', checkin: 'help-circle', done: 'check-circle', no_show: 'user-x', cancelled: 'x-circle' } as const;

export function StateBadge({ state }: { state: OccurrenceState }) {
  const t = useT();
  const { c } = useTheme();
  const [fg, bg] = { upcoming: [c.muted, c.surfaceAlt], now: [c.accentText, c.accent], checkin: [c.warning, c.warningSoft], done: [c.success, c.successSoft], no_show: [c.warning, c.warningSoft], cancelled: [c.danger, c.dangerSoft] }[state];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, minHeight: 24, borderRadius: radius.pill, backgroundColor: bg }}>
      <Icon name={STATE_ICON[state]} size={13} color={fg} />
      <Text variant="caption" color={fg}>
        {t(`calendar.state.${state}`)}
      </Text>
    </View>
  );
}

export function ConflictBadge() {
  const t = useT();
  const { c } = useTheme();
  return (
    <View accessibilityLabel={t('calendar.conflict.badgeA11y')} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: space.sm, minHeight: 24, borderRadius: radius.pill, backgroundColor: c.warningSoft }}>
      <Icon name="alert-triangle" size={13} color={c.warning} />
      <Text variant="caption" color={c.warning}>
        {t('calendar.conflict.badge')}
      </Text>
    </View>
  );
}

function Progress({ pct, color }: { pct: number; color: string }) {
  const { c } = useTheme();
  return (
    <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(pct) }} style={{ height: 6, borderRadius: 3, backgroundColor: c.surface, overflow: 'hidden' }}>
      <View style={{ height: 6, borderRadius: 3, backgroundColor: color, width: `${pct}%` }} />
    </View>
  );
}

/** One session as a card tinted with its owner's color; Complete is one tap once it has started. */
export function OccurrenceCard({
  occ,
  owner,
  now,
  conflict,
  index,
  onPress,
  onComplete,
  onRestore,
}: {
  occ: Occurrence;
  owner: Owner;
  now: Now;
  conflict?: boolean;
  index?: number;
  onPress: () => void;
  onComplete: () => void;
  onRestore: () => void;
}) {
  const t = useT();
  const f = useFormat();
  const { c, palette } = useTheme();
  const p = palette[owner.color % palette.length];
  const state = occurrenceState(occ, now.date, now.time);
  const cancelled = state === 'cancelled';
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))}` : f.duration(occ.durationMin);
  const detail = occ.lesson
    ? [occ.lesson.status === 'done' ? null : t(`capture.status.${occ.lesson.status}`), occ.lesson.topic].filter(Boolean).join(' · ') || t('capture.today.logged')
    : [owner.subject, f.duration(occ.durationMin)].filter(Boolean).join(' · ');
  const note = countdown(occ, state, now, t, f);
  const pct = state === 'now' && occ.startTime ? Math.min(100, Math.max(0, ((minutes(now.time) - minutes(occ.startTime)) / occ.durationMin) * 100)) : 0;
  const a11y = [owner.name, when, t(`calendar.state.${state}`)].join(', ');

  return (
    <Reveal index={index}>
      <View style={{ backgroundColor: p.bg, borderRadius: radius.lg, padding: space.md, gap: space.sm, opacity: cancelled ? 0.7 : 1 }}>
        <PressableScale scaleTo={0.985} accessibilityRole="button" accessibilityLabel={a11y} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 56, borderRadius: radius.md }}>
          <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={48} group={owner.kind === 'group'} />
          <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
            <Text variant="bodyStrong" numberOfLines={1} style={cancelled ? { textDecorationLine: 'line-through' } : undefined}>
              {owner.name}
            </Text>
            <Text variant="label" tabular color={p.fg} numberOfLines={1}>
              {when}
            </Text>
            <Text variant="small" color={occ.lesson && state === 'done' ? c.success : c.muted} numberOfLines={1}>
              {detail}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: space.xs }}>
            {state === 'upcoming' ? null : <StateBadge state={state} />}
            {conflict ? <ConflictBadge /> : null}
            {note ? (
              <Text variant="caption" color={c.muted} tabular>
                {note}
              </Text>
            ) : null}
          </View>
        </PressableScale>
        {state === 'now' ? <Progress pct={pct} color={c.accent} /> : null}
        {state === 'now' || state === 'checkin' ? (
          <Button kind="primary" icon="check" label={t('calendar.complete')} onPress={onComplete} />
        ) : cancelled && !occ.lesson ? (
          <Button kind="ghost" icon="rotate-ccw" label={t('calendar.restore')} onPress={onRestore} style={{ alignSelf: 'flex-start' }} />
        ) : null}
      </View>
    </Reveal>
  );
}
