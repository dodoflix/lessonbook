import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { useQuery } from '@/db/db';
import type { Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, ownerCols, useOwners } from '@/features/capture/data';
import { OwnerPicker } from '@/features/capture/OwnerPicker';
import { parseTime } from '@/features/capture/schedule';
import { closeSheet, confirmDestructive } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Avatar, Button, Sheet, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { cancelOccurrence, deleteOneOff, editSeriesFrom, endSeriesFrom, rescheduleOccurrence, restoreOccurrence } from './actions';
import { ConflictNote, useDraftConflict, WeekdayChips, WhenFields, type WhenDraft } from './forms';
import { endTimeOf, findConflicts, type Occurrence, occurrenceState, originalDate, useOccurrence, useOccurrences } from './occurrences';
import { siblingsOf } from './series';
import { StateBadge } from './ui';
import { useNow } from './useNow';

export type SessionMode = 'view' | 'reschedule' | 'cancel' | 'series';

const logSheet = (params: Record<string, string>) => router.replace({ pathname: '/log', params });

/** One session: details, completion, and everything you can change about it. */
export function SessionDetail({ occKey, date, mode: first = 'view' }: { occKey: string; date?: string; mode?: SessionMode }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const owners = useOwners();
  const occ = useOccurrence(occKey, date);
  const slots = useQuery<Slot>('SELECT * FROM slots WHERE deleted = 0');
  const day = useOccurrences(occ?.date ?? today(), occ?.date ?? today());
  const now = useNow();
  const [mode, setMode] = useState<SessionMode>(first);
  if (!owners || occ === undefined || !slots || !day) return null;

  const owner = occ && owners.find((o) => o.id === (occ.studentId ?? occ.groupId));
  if (!occ || !owner) {
    return (
      <Sheet title={t('calendar.session.title')} onClose={closeSheet}>
        <Text color={c.muted}>{t('calendar.session.gone')}</Text>
      </Sheet>
    );
  }

  const state = occurrenceState(occ, now.date, now.time);
  const slot = slots.find((s) => s.id === occ.slotId);
  const series = slot ? siblingsOf(slot, slots) : [];
  const from = occ.slotId ? originalDate(occ.key) : occ.date;
  const endFrom = occ.lesson ? addDays(from, 1) : from; // a logged session stays; the series ends after it
  const toView = () => setMode('view');

  if (mode === 'reschedule') return <Reschedule occ={occ} owners={owners} onClose={toView} />;
  if (mode === 'series' && slot) return <EditSeries occ={occ} owner={owner} owners={owners} series={series} from={from} onClose={toView} />;
  if (mode === 'cancel') {
    return (
      <Sheet title={t('calendar.cancel.title')} onClose={toView}>
        <View style={{ gap: space.xs }}>
          <Button
            size="lg"
            icon="x-circle"
            label={t('calendar.cancel.plain')}
            onPress={async () => {
              await cancelOccurrence(occ);
              closeSheet();
            }}
          />
          <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>
            {t('calendar.cancel.plainHint')}
          </Text>
        </View>
        <View style={{ gap: space.xs }}>
          <Button size="lg" icon="user-x" label={t('calendar.cancel.noShow')} onPress={() => logSheet({ eventKey: occ.key, date: occ.date, status: 'no_show' })} />
          <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>
            {t('calendar.cancel.noShowHint')}
          </Text>
        </View>
      </Sheet>
    );
  }

  const clash = findConflicts(day).has(occ.key);
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))} · ${f.duration(occ.durationMin)}` : f.duration(occ.durationMin);
  const open = state !== 'done' && state !== 'no_show' && state !== 'cancelled';
  const cancelledPlain = occ.status === 'cancelled' && !occ.lesson;

  async function end() {
    if (await confirmDestructive(t('calendar.end.title'), t('calendar.end.body', { date: f.date(endFrom, 'long') }), t('calendar.end.action'), t('common.actions.cancel'))) {
      await endSeriesFrom(occ!.slotId!, endFrom);
      closeSheet();
    }
  }

  async function del() {
    if (await confirmDestructive(t('calendar.delete.title'), t('calendar.delete.body'), t('common.actions.delete'), t('common.actions.cancel'))) {
      await deleteOneOff(occ!);
      closeSheet();
    }
  }

  return (
    <Sheet title={t('calendar.session.title')} onClose={closeSheet}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
        <Avatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={56} group={owner.kind === 'group'} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="heading" numberOfLines={2}>
            {owner.name}
          </Text>
          {owner.subject ? (
            <Text color={c.muted} numberOfLines={1}>
              {owner.subject}
            </Text>
          ) : null}
        </View>
        <StateBadge state={state} />
      </View>

      <View style={{ gap: space.xs }}>
        <Text variant="bodyStrong">{`${f.weekday(isoWeekday(occ.date))}, ${f.date(occ.date, 'long')}`}</Text>
        <Text color={c.muted} tabular>
          {when}
        </Text>
        {series.length ? (
          <Text variant="small" color={c.muted}>
            {t('calendar.session.repeats', { days: series.map((s) => f.weekday(s.weekday, 'short')).join(', ') })}
            {slot?.ends_on ? ` · ${t('calendar.session.until', { date: f.date(slot.ends_on) })}` : ''}
          </Text>
        ) : null}
      </View>

      {clash ? <ConflictNote with={day.find((o) => o.key !== occ.key && findConflicts([occ, o]).size > 0) ?? null} owners={owners} /> : null}

      {occ.lesson ? (
        <View style={{ gap: space.xs, padding: space.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
          <Text variant="small" color={c.muted}>
            {t(`capture.status.${occ.lesson.status}`)}
          </Text>
          {occ.lesson.topic ? <Text variant="bodyStrong">{occ.lesson.topic}</Text> : null}
        </View>
      ) : null}

      <View style={{ gap: space.sm }}>
        {occ.lesson ? <Button kind="primary" size="lg" icon="edit-2" label={t('calendar.session.openLesson')} onPress={() => logSheet({ lessonId: occ.lesson!.id })} /> : null}
        {open && !cancelledPlain ? <Button kind="primary" size="lg" icon="check" label={t('calendar.complete')} onPress={() => logSheet({ eventKey: occ.key, date: occ.date })} /> : null}
        {cancelledPlain ? <Button kind="primary" size="lg" icon="rotate-ccw" label={t('calendar.restore')} onPress={async () => { await restoreOccurrence(occ); closeSheet(); }} /> : null}
        {open && !cancelledPlain ? (
          <View style={{ flexDirection: 'row', gap: space.sm }}>
            <Button icon="calendar" label={t('calendar.session.reschedule')} onPress={() => setMode('reschedule')} style={{ flex: 1 }} />
            <Button icon="x-circle" label={t('calendar.session.cancel')} onPress={() => setMode('cancel')} style={{ flex: 1 }} />
          </View>
        ) : null}
        {slot && !occ.lesson ? <Button icon="repeat" label={t('calendar.session.editSeries')} onPress={() => setMode('series')} /> : null}
      </View>
      {slot || (!occ.slotId && !occ.lesson) ? (
        <View style={{ gap: space.sm, marginTop: space.md }}>
          {slot ? <Button kind="danger" icon="slash" label={t('calendar.session.endSeries')} onPress={end} /> : null}
          {!occ.slotId && !occ.lesson ? <Button kind="danger" icon="trash-2" label={t('calendar.session.delete')} onPress={del} /> : null}
        </View>
      ) : null}
    </Sheet>
  );
}

function Reschedule({ occ, owners, onClose }: { occ: Occurrence; owners: Owner[]; onClose: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const { lessonMinutes } = useSettings();
  const [when, setWhen] = useState<WhenDraft>({ date: occ.date, time: occ.startTime ?? '', duration: occ.durationMin });
  const time = parseTime(when.time);
  const dur = when.duration ?? lessonMinutes;
  const valid = !!time && dur > 0 && /^\d{4}-\d{2}-\d{2}$/.test(when.date);
  const clash = useDraftConflict({ date: when.date, time: when.time, durationMin: dur, ignoreKey: occ.key });
  return (
    <Sheet
      title={t('calendar.session.reschedule')}
      onClose={onClose}
      primary={{
        label: t('common.actions.save'),
        disabled: !valid,
        onPress: async () => {
          await rescheduleOccurrence(occ, { date: when.date, startTime: time!, durationMin: dur });
          closeSheet();
        },
      }}>
      <WhenFields value={when} onChange={setWhen} />
      {occ.slotId ? (
        <Text variant="small" color={c.muted}>
          {t('calendar.session.rescheduleHint')}
        </Text>
      ) : null}
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}

function EditSeries({ occ, owner, owners, series, from, onClose }: { occ: Occurrence; owner: Owner; owners: Owner[]; series: Slot[]; from: string; onClose: () => void }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { lessonMinutes } = useSettings();
  const [who, setWho] = useState<Owner | null>(owner);
  const [weekdays, setWeekdays] = useState(series.map((s) => s.weekday));
  const [time, setTime] = useState(series[0].start_time);
  const [duration, setDuration] = useState<number | null>(series[0].duration_min);
  const start = parseTime(time);
  const dur = duration ?? lessonMinutes;
  const valid = !!who && !!start && dur > 0 && weekdays.length > 0;
  const clash = useDraftConflict({ date: from, time, durationMin: dur, weekdays, endsOn: series[0].ends_on, ignoreKey: occ.key });
  return (
    <Sheet
      title={t('calendar.session.editSeries')}
      onClose={onClose}
      primary={{
        label: t('common.actions.save'),
        disabled: !valid,
        onPress: async () => {
          await editSeriesFrom(series[0].id, from, { ...ownerCols(who!), weekdays, startTime: start!, durationMin: dur });
          closeSheet();
        },
      }}>
      <Text color={c.muted}>{t('calendar.series.from', { date: f.date(from, 'long') })}</Text>
      <OwnerPicker owners={owners} value={who} onChange={setWho} />
      <WeekdayChips value={weekdays} onChange={setWeekdays} />
      <WhenFields value={{ date: from, time, duration }} onChange={(w) => { setTime(w.time); setDuration(w.duration); }} showDate={false} />
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}
