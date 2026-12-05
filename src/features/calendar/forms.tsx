/** Form pieces shared by the session sheet: owner, date/time/duration, weekdays and the inline conflict note. */
import { useState } from 'react';

import type { Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { durationChips, lessonCountFor } from '@/domain/money';
import type { Owner } from '@/features/capture/data';
import { LessonCountField } from '@/features/money/LessonCount';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Chip, ChipRow, DateField, Field, Icon, IconButton, Select, type SelectOption, Text, TimeField, Toggle } from '@/ui/kit';

import styles from './forms.module.css';
import { endTimeOf, expandOccurrences, findConflicts, type Occurrence, useOccurrences } from './occurrences';

const RECENT = 5;

export interface WhenDraft {
  date: string;
  time: string;
  duration: number | null; // null = settings default
}

/** Student/group chooser: the few most recent first, then everyone A–Z (searchable). */
export function OwnerSelect({ owners, value, onChange }: { owners: Owner[]; value: Owner | null; onChange: (o: Owner) => void }) {
  const t = useT();
  const active = owners.filter((o) => !o.archived);
  const option = (o: Owner): SelectOption => ({
    value: o.id,
    label: o.name,
    subtitle: o.kind === 'group' ? [t('capture.owner.group'), o.subject].filter(Boolean).join(' · ') : o.subject || undefined,
    leading: <OwnerAvatar name={o.name} avatar={o.avatar} seed={o.id} color={o.color} size={36} group={o.kind === 'group'} />,
  });
  return (
    <Select
      title={t('capture.owner.title')}
      placeholder={t('capture.owner.title')}
      value={value?.id ?? null}
      onChange={(id) => onChange(owners.find((o) => o.id === id)!)}
      sections={[
        { title: t('capture.owner.recent'), options: active.slice(0, RECENT).filter((o) => o.last).map(option) },
        { title: t('capture.owner.all'), options: [...active].sort((a, b) => compareNames(a.name, b.name)).map(option) },
      ]}
    />
  );
}

/** Session length: lesson-count chips under lesson billing (length = count × lesson minutes), else minutes. */
export function DurationField({ value, onChange }: { value: number | null; onChange: (m: number | null) => void }) {
  const { billingUnit, lessonMinutes } = useSettings();
  if (billingUnit !== 'lesson') return <MinutesField value={value} onChange={onChange} />;
  return <LessonCountField value={value ? lessonCountFor(value, lessonMinutes) : 1} onChange={(n) => onChange(n * lessonMinutes)} />;
}

function MinutesField({ value, onChange }: { value: number | null; onChange: (m: number | null) => void }) {
  const t = useT();
  const f = useFormat();
  const settings = useSettings();
  const durations = durationChips(settings.durations, settings.lessonMinutes);
  const dur = value ?? settings.lessonMinutes;
  const custom = !durations.includes(dur);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(String(dur));
  return (
    <div className={styles.stack}>
      <div className={styles.inline}>
        <ChipRow>
          {durations.map((m) => (
            <Chip
              key={m}
              label={f.duration(m)}
              selected={dur === m && !open}
              onClick={() => {
                onChange(m);
                setOpen(false);
                setText(String(m));
              }}
            />
          ))}
        </ChipRow>
        <Chip icon="edit-2" label="" a11y={t('calendar.form.durationOther')} selected={open || custom} onClick={() => setOpen(true)} />
      </div>
      {open || custom ? (
        <Field
          aria-label={t('calendar.form.minutes')}
          placeholder={t('calendar.form.minutes')}
          inputMode="numeric"
          value={text}
          autoFocus={open && !custom}
          className={styles.narrow}
          onChangeText={(v) => {
            setText(v);
            onChange(parseInt(v, 10) > 0 ? parseInt(v, 10) : 0);
          }}
        />
      ) : null}
    </div>
  );
}

/** Today / Tomorrow / picked date, start time and duration. */
export function WhenFields({ value, onChange, showDate = true }: { value: WhenDraft; onChange: (v: WhenDraft) => void; showDate?: boolean }) {
  const t = useT();
  const f = useFormat();
  const days = [today(), addDays(today(), 1)];
  const [other, setOther] = useState(!days.includes(value.date));
  const [asked, setAsked] = useState(false); // the Date chip was tapped: open the picker right away
  const patch = (x: Partial<WhenDraft>) => onChange({ ...value, ...x });
  return (
    <div className={styles.stack}>
      {showDate ? (
        <div className={styles.stack}>
          <div className={styles.chips}>
            {days.map((d) => (
              <Chip
                key={d}
                label={f.relativeDay(d)}
                selected={value.date === d && !other}
                onClick={() => {
                  patch({ date: d });
                  setOther(false);
                  setAsked(false);
                }}
              />
            ))}
            <Chip
              label={t('calendar.form.date')}
              icon="calendar"
              selected={other}
              onClick={() => {
                setOther(true);
                setAsked(true);
              }}
            />
          </div>
          {other ? <DateField aria-label={t('calendar.form.date')} value={value.date} onChange={(date) => patch({ date })} autoOpen={asked} /> : null}
        </div>
      ) : null}
      <TimeField aria-label={t('calendar.form.startTime')} value={value.time || null} onChange={(time) => patch({ time: time ?? '' })} />
      <DurationField value={value.duration} onChange={(duration) => patch({ duration })} />
    </div>
  );
}

/** Seven equal pills so the week never wraps. */
export function WeekdayPills({ value, onChange }: { value: number[]; onChange: (w: number[]) => void }) {
  const f = useFormat();
  return (
    <div className={styles.weekdays}>
      {[1, 2, 3, 4, 5, 6, 7].map((w) => {
        const on = value.includes(w);
        return (
          <button key={w} type="button" aria-pressed={on} className={styles.pill} onClick={() => onChange(on ? value.filter((x) => x !== w) : [...value, w])}>
            {f.weekday(w, 'short')}
          </button>
        );
      })}
    </div>
  );
}

/**
 * First existing session a draft would overlap (weekly drafts are checked a month ahead), or null.
 * `ignoreKey` is the session being moved, `ignoreSlots` the series being edited. Non-blocking: the UI only warns.
 */
export function useDraftConflict(d: { date: string; time: string; durationMin: number; weekdays?: number[]; endsOn?: string | null; ignoreKey?: string; ignoreSlots?: string[] }): Occurrence | null {
  const date = d.date;
  const weekly = !!d.weekdays?.length;
  const horizon = addDays(date, 27);
  const to = weekly ? (d.endsOn && d.endsOn < horizon ? d.endsOn : horizon) : date;
  const existing = useOccurrences(date, to < date ? date : to);
  const time = d.time;
  if (!existing || !time || d.durationMin <= 0) return null;
  const draft = expandOccurrences(
    (weekly ? d.weekdays! : [isoWeekday(date)]).map(
      (weekday) => ({ id: `draft${weekday}`, updated_at: '', deleted: 0, weekday, start_time: time, duration_min: d.durationMin, student_id: 'draft', group_id: null, starts_on: date, ends_on: weekly ? (d.endsOn ?? null) : date }) satisfies Slot,
    ),
    [],
    [],
    date,
    to,
  );
  for (const x of draft) for (const e of existing) if (e.key !== d.ignoreKey && !(e.slotId && d.ignoreSlots?.includes(e.slotId)) && findConflicts([x, e]).size) return e;
  return null;
}

export function ConflictNote({ with: other, owners }: { with: Occurrence | null; owners: Owner[] }) {
  const t = useT();
  const f = useFormat();
  if (!other) return null;
  const name = owners.find((o) => o.id === (other.studentId ?? other.groupId))?.name ?? '';
  return (
    <div role="alert" className={styles.note}>
      <Icon name="alert-triangle" size={18} />
      <Text variant="small" color="inherit">
        {t('calendar.conflict.with', { name, time: `${f.relativeDay(other.date)} ${f.time(other.startTime!)}–${f.time(endTimeOf(other.startTime!, other.durationMin))}` })}
      </Text>
    </div>
  );
}

/** Weekly repetition of a new lesson/session: `days` null = the weekday of the date, `endsOn` null = no end. */
export interface RepeatDraft {
  on: boolean;
  days: number[] | null;
  endsOn: string | null;
}

export const NO_REPEAT: RepeatDraft = { on: false, days: null, endsOn: null };

/** Weekdays and last day a repeat draft means for a series starting `date` (an end before the start is pushed to the start). */
export const repeatOf = (r: RepeatDraft, date: string) => ({
  weekdays: r.days ?? [isoWeekday(date)],
  until: r.endsOn === null ? null : r.endsOn < date ? date : r.endsOn,
});

/** "Repeat weekly" switch; when on: weekday pills and an optional end date. */
export function RepeatFields({ date, value, onChange }: { date: string; value: RepeatDraft; onChange: (v: RepeatDraft) => void }) {
  const t = useT();
  const { weekdays, until } = repeatOf(value, date);
  return (
    <div className={styles.stack}>
      <Toggle label={t('capture.log.repeat')} value={value.on} onChange={(on) => onChange({ ...value, on })} />
      {value.on ? (
        <>
          <WeekdayPills value={weekdays} onChange={(days) => onChange({ ...value, days })} />
          {until ? (
            <div className={styles.inline}>
              <DateField label={t('calendar.form.endsOn')} value={until} onChange={(endsOn) => onChange({ ...value, endsOn })} min={date} />
              <IconButton icon="x" label={t('common.actions.close')} onClick={() => onChange({ ...value, endsOn: null })} />
            </div>
          ) : (
            <div className={styles.chips}>
              <Chip icon="plus" label={t('calendar.form.endsOn')} onClick={() => onChange({ ...value, endsOn: addDays(date, 84) })} />
            </div>
          )}
        </>
      ) : null}
    </div>
  );
}
