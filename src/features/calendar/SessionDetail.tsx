import { useState } from 'react';
import { useLocation } from 'react-router';

import { useQuery } from '@/db/db';
import type { Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, ownerCols, useOwners } from '@/features/capture/data';
import { useT } from '@/i18n';
import { closeModal, navigate } from '@/nav';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Button, Card, closeSheet, confirm, Fill, Grid, Row, Sheet, Stack, Text } from '@/ui/kit';

import { cancelOccurrence, deleteOneOff, editSeriesFrom, endSeriesFrom, rescheduleOccurrence, restoreOccurrence } from './actions';
import { ConflictNote, OwnerSelect, useDraftConflict, WeekdayPills, WhenFields, type WhenDraft } from './forms';
import { endTimeOf, findConflicts, type Occurrence, occurrenceState, originalDate, useOccurrence, useOccurrences } from './occurrences';
import { siblingsOf } from './series';
import { StateBadge } from './ui';
import { useNow } from './useNow';

export type SessionMode = 'view' | 'reschedule' | 'cancel' | 'series';

/** One session: details, completion, and everything you can change about it. */
export function SessionDetail({ occKey, date, mode: first = 'view' }: { occKey: string; date?: string; mode?: SessionMode }) {
  const t = useT();
  const f = useFormat();
  const owners = useOwners();
  const occ = useOccurrence(occKey, date);
  const slots = useQuery<Slot>('SELECT * FROM slots WHERE deleted = 0');
  const day = useOccurrences(occ?.date ?? today(), occ?.date ?? today());
  const now = useNow();
  const { state: routeState } = useLocation();
  const [mode, setMode] = useState<SessionMode>(first);
  if (!owners || occ === undefined || !slots || !day) return null;

  const owner = occ && owners.find((o) => o.id === (occ.studentId ?? occ.groupId));
  if (!occ || !owner) {
    return (
      <Sheet title={t('calendar.session.title')} onClose={closeModal}>
        <Text tone="muted">{t('calendar.session.gone')}</Text>
      </Sheet>
    );
  }

  // Each mode's Sheet is keyed: a Dialog that was closed (to go back to the view) must not be reused.
  // The log sheet replaces this one, so closing it lands back on the calendar.
  const log = (params: Record<string, string>) => navigate(`/log?${new URLSearchParams(params)}`, { replace: true, state: routeState });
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
      <Sheet key="cancel" title={t('calendar.cancel.title')} onClose={toView}>
        <Stack gap="xs">
          <Button
            size="lg"
            icon="x-circle"
            label={t('calendar.cancel.plain')}
            onClick={async () => {
              await cancelOccurrence(occ);
              closeSheet(closeModal);
            }}
          />
          <Text variant="small" tone="muted" center>
            {t('calendar.cancel.plainHint')}
          </Text>
        </Stack>
        <Stack gap="xs">
          <Button size="lg" icon="user-x" label={t('calendar.cancel.noShow')} onClick={() => log({ eventKey: occ.key, date: occ.date, status: 'no_show' })} />
          <Text variant="small" tone="muted" center>
            {t('calendar.cancel.noShowHint')}
          </Text>
        </Stack>
      </Sheet>
    );
  }

  const clash = findConflicts(day).has(occ.key);
  const when = occ.startTime ? `${f.time(occ.startTime)} – ${f.time(endTimeOf(occ.startTime, occ.durationMin))} · ${f.duration(occ.durationMin)}` : f.duration(occ.durationMin);
  const open = state !== 'done' && state !== 'no_show' && state !== 'cancelled';
  const cancelledPlain = occ.status === 'cancelled' && !occ.lesson;
  const primary = occ.lesson
    ? { label: t('calendar.session.openLesson'), onPress: () => log({ lessonId: occ.lesson!.id }) }
    : cancelledPlain
      ? { label: t('calendar.restore'), onPress: async () => { await restoreOccurrence(occ); closeSheet(); } }
      : { label: t('calendar.complete'), onPress: () => log({ eventKey: occ.key, date: occ.date }) };

  async function end() {
    if (await confirm({ title: t('calendar.end.title'), body: t('calendar.end.body', { date: f.date(endFrom, 'long') }), confirmLabel: t('calendar.end.action'), danger: true })) {
      await endSeriesFrom(occ!.slotId!, endFrom);
      closeSheet();
    }
  }

  async function del() {
    if (await confirm({ title: t('calendar.delete.title'), body: t('calendar.delete.body'), confirmLabel: t('common.actions.delete'), danger: true })) {
      await deleteOneOff(occ!);
      closeSheet();
    }
  }

  return (
    <Sheet key="view" title={t('calendar.session.title')} onClose={closeModal} primary={primary}>
      <Row gap="md">
        <OwnerAvatar name={owner.name} avatar={owner.avatar} seed={owner.id} color={owner.color} size={56} group={owner.kind === 'group'} />
        <Fill gap="2xs">
          <Text variant="heading" lines={2}>
            {owner.name}
          </Text>
          {owner.subject ? (
            <Text tone="muted" lines={1}>
              {owner.subject}
            </Text>
          ) : null}
        </Fill>
        <StateBadge state={state} />
      </Row>

      <Stack gap="xs">
        <Text variant="bodyStrong">{`${f.weekday(isoWeekday(occ.date))}, ${f.date(occ.date, 'long')}`}</Text>
        <Text tone="muted" tabular>
          {when}
        </Text>
        {series.length ? (
          <Text variant="small" tone="muted">
            {t('calendar.session.repeats', { days: series.map((s) => f.weekday(s.weekday, 'short')).join(', ') })}
            {slot?.ends_on ? ` · ${t('calendar.session.until', { date: f.date(slot.ends_on) })}` : ''}
          </Text>
        ) : null}
      </Stack>

      {clash ? <ConflictNote with={day.find((o) => o.key !== occ.key && findConflicts([occ, o]).size > 0) ?? null} owners={owners} /> : null}

      {occ.lesson ? (
        <Card tone="alt" pad="md" radius="md">
          <Stack gap="xs">
            <Text variant="small" tone="muted">
              {t(`capture.status.${occ.lesson.status}`)}
            </Text>
            {occ.lesson.topic ? <Text variant="bodyStrong">{occ.lesson.topic}</Text> : null}
          </Stack>
        </Card>
      ) : null}

      <Stack gap="xl">
        <Stack gap="sm">
          {open && !cancelledPlain ? (
            <Grid columns={2} gap="sm">
              <Button icon="calendar" label={t('calendar.session.reschedule')} onClick={() => setMode('reschedule')} />
              <Button icon="x-circle" label={t('calendar.session.cancel')} onClick={() => setMode('cancel')} />
            </Grid>
          ) : null}
          {slot && !occ.lesson ? <Button icon="repeat" label={t('calendar.session.editSeries')} onClick={() => setMode('series')} /> : null}
        </Stack>
        {slot || (!occ.slotId && !occ.lesson) ? (
          <Stack gap="sm">
            {slot ? <Button kind="danger" icon="slash" label={t('calendar.session.endSeries')} onClick={end} /> : null}
            {!occ.slotId && !occ.lesson ? <Button kind="danger" icon="trash-2" label={t('calendar.session.delete')} onClick={del} /> : null}
          </Stack>
        ) : null}
      </Stack>
    </Sheet>
  );
}

function Reschedule({ occ, owners, onClose }: { occ: Occurrence; owners: Owner[]; onClose: () => void }) {
  const t = useT();
  const { lessonMinutes } = useSettings();
  const [when, setWhen] = useState<WhenDraft>({ date: occ.date, time: occ.startTime ?? '', duration: occ.durationMin });
  const dur = when.duration ?? lessonMinutes;
  const valid = !!when.time && dur > 0;
  const clash = useDraftConflict({ date: when.date, time: when.time, durationMin: dur, ignoreKey: occ.key });
  return (
    <Sheet
      title={t('calendar.session.reschedule')}
      onClose={onClose}
      primary={{
        label: t('common.actions.save'),
        disabled: !valid,
        onPress: async () => {
          await rescheduleOccurrence(occ, { date: when.date, startTime: when.time, durationMin: dur });
          closeSheet(closeModal);
        },
      }}>
      <WhenFields value={when} onChange={setWhen} />
      {occ.slotId ? (
        <Text variant="small" tone="muted">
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
  const { lessonMinutes } = useSettings();
  const [who, setWho] = useState<Owner>(owner);
  const [weekdays, setWeekdays] = useState(series.map((s) => s.weekday));
  const [time, setTime] = useState(series[0].start_time);
  const [duration, setDuration] = useState<number | null>(series[0].duration_min);
  const dur = duration ?? lessonMinutes;
  const valid = !!time && dur > 0 && weekdays.length > 0;
  const clash = useDraftConflict({ date: from, time, durationMin: dur, weekdays, endsOn: series[0].ends_on, ignoreKey: occ.key, ignoreSlots: series.map((x) => x.id) });
  return (
    <Sheet
      title={t('calendar.session.editSeries')}
      onClose={onClose}
      primary={{
        label: t('common.actions.save'),
        disabled: !valid,
        onPress: async () => {
          await editSeriesFrom(series[0].id, from, { ...ownerCols(who), weekdays, startTime: time, durationMin: dur });
          closeSheet(closeModal);
        },
      }}>
      <Text tone="muted">{t('calendar.series.from', { date: f.date(from, 'long') })}</Text>
      <OwnerSelect owners={owners} value={who} onChange={setWho} />
      <WeekdayPills value={weekdays} onChange={setWeekdays} />
      <WhenFields
        value={{ date: from, time, duration }}
        onChange={(w) => {
          setTime(w.time);
          setDuration(w.duration);
        }}
        showDate={false}
      />
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}
