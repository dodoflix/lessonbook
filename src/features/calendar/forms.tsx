/** Form pieces shared by the session sheet: date/time/duration, weekdays and the inline conflict note. */
import { useState } from 'react';
import { View } from 'react-native';

import type { Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { durationChips, lessonCountFor } from '@/domain/money';
import type { Owner } from '@/features/capture/data';
import { isValidDate, parseTime } from '@/features/capture/schedule';
import { LessonCountField } from '@/features/money/LessonCount';
import { useT } from '@/i18n';
import { Chip, Field, Icon, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { endTimeOf, expandOccurrences, findConflicts, type Occurrence, useOccurrences } from './occurrences';

const row = { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm } as const;

export interface WhenDraft {
  date: string;
  time: string;
  duration: number | null; // null = settings default
}

/** Session length: lesson-count chips under lesson billing (length = count × lesson minutes), else minutes. */
export function DurationField({ value, onChange }: { value: number | null; onChange: (m: number | null) => void }) {
  const t = useT();
  const { c } = useTheme();
  const { billingUnit, lessonMinutes } = useSettings();
  if (billingUnit !== 'lesson') return <MinutesField value={value} onChange={onChange} />;
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.muted}>
        {t('money.lesson.count')}
      </Text>
      <LessonCountField value={value ? lessonCountFor(value, lessonMinutes) : 1} onChange={(n) => onChange(n * lessonMinutes)} />
    </View>
  );
}

function MinutesField({ value, onChange }: { value: number | null; onChange: (m: number | null) => void }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const settings = useSettings();
  const durations = durationChips(settings.durations, settings.lessonMinutes);
  const dur = value ?? settings.lessonMinutes;
  const custom = !durations.includes(dur);
  const [open, setOpen] = useState(custom);
  const [text, setText] = useState(String(dur));
  return (
    <View style={{ gap: space.sm }}>
      <Text variant="label" color={c.muted}>
        {t('calendar.form.duration')}
      </Text>
      <View style={row}>
        {durations.map((m) => (
          <Chip key={m} label={f.duration(m)} selected={dur === m && !open} onPress={() => { onChange(m); setOpen(false); setText(String(m)); }} />
        ))}
        <Chip label={t('calendar.form.durationOther')} selected={open || custom} onPress={() => setOpen(true)} />
      </View>
      {open || custom ? (
        <Field
          label={t('calendar.form.minutes')}
          value={text}
          keyboardType="number-pad"
          onChangeText={(v) => {
            setText(v);
            onChange(parseInt(v, 10) > 0 ? parseInt(v, 10) : 0);
          }}
          style={{ maxWidth: 160 }}
        />
      ) : null}
    </View>
  );
}

/** Date chips for the coming week + a typed date, start time and duration. */
export function WhenFields({ value, onChange, showDate = true }: { value: WhenDraft; onChange: (v: WhenDraft) => void; showDate?: boolean }) {
  const t = useT();
  const f = useFormat();
  const days = Array.from({ length: 7 }, (_, i) => addDays(today(), i));
  const [other, setOther] = useState(!days.includes(value.date));
  const time = parseTime(value.time);
  const patch = (x: Partial<WhenDraft>) => onChange({ ...value, ...x });
  return (
    <View style={{ gap: space.lg }}>
      {showDate ? (
        <View style={{ gap: space.sm }}>
          <View style={row}>
            {days.map((d) => (
              <Chip key={d} label={f.relativeDay(d)} selected={value.date === d && !other} onPress={() => { patch({ date: d }); setOther(false); }} />
            ))}
            <Chip label={t('calendar.form.otherDate')} icon="calendar" selected={other} onPress={() => setOther(true)} />
          </View>
          {other ? (
            <Field label={t('calendar.form.date')} value={value.date} onChangeText={(date) => patch({ date })} placeholder="YYYY-MM-DD" error={isValidDate(value.date) ? undefined : t('calendar.form.dateError')} style={{ maxWidth: 200 }} />
          ) : null}
        </View>
      ) : null}
      <Field
        label={t('calendar.form.startTime')}
        value={value.time}
        onChangeText={(v) => patch({ time: v })}
        onBlur={() => time && patch({ time })}
        placeholder={t('capture.log.timePlaceholder')}
        keyboardType="numbers-and-punctuation"
        error={!value.time.trim() || time ? undefined : t('capture.log.timeError')}
        style={{ maxWidth: 200 }}
      />
      <DurationField value={value.duration} onChange={(duration) => patch({ duration })} />
    </View>
  );
}

export function WeekdayChips({ value, onChange }: { value: number[]; onChange: (w: number[]) => void }) {
  const f = useFormat();
  return (
    <View style={row}>
      {[1, 2, 3, 4, 5, 6, 7].map((w) => (
        <Chip key={w} label={f.weekday(w, 'short')} selected={value.includes(w)} onPress={() => onChange(value.includes(w) ? value.filter((x) => x !== w) : [...value, w])} />
      ))}
    </View>
  );
}

/**
 * First existing session a draft would overlap (weekly drafts are checked a month ahead), or null.
 * `ignoreKey` is the session being moved. Non-blocking: the UI only warns.
 */
export function useDraftConflict(d: { date: string; time: string; durationMin: number; weekdays?: number[]; endsOn?: string | null; ignoreKey?: string }): Occurrence | null {
  const date = isValidDate(d.date) ? d.date : today();
  const weekly = !!d.weekdays?.length;
  const horizon = addDays(date, 27);
  const to = weekly ? (d.endsOn && isValidDate(d.endsOn) && d.endsOn < horizon ? d.endsOn : horizon) : date;
  const existing = useOccurrences(date, to < date ? date : to);
  const time = parseTime(d.time);
  if (!existing || !time || d.durationMin <= 0 || !isValidDate(d.date)) return null;
  const draft = expandOccurrences(
    (weekly ? d.weekdays! : [isoWeekday(date)]).map((weekday) => ({ id: `draft${weekday}`, updated_at: '', deleted: 0, weekday, start_time: time, duration_min: d.durationMin, student_id: 'draft', group_id: null, starts_on: date, ends_on: weekly ? (d.endsOn ?? null) : date }) satisfies Slot),
    [],
    [],
    date,
    to,
  );
  for (const x of draft) for (const e of existing) if (e.key !== d.ignoreKey && findConflicts([x, e]).size) return e;
  return null;
}

export function ConflictNote({ with: other, owners }: { with: Occurrence | null; owners: Owner[] }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  if (!other) return null;
  const name = owners.find((o) => o.id === (other.studentId ?? other.groupId))?.name ?? '';
  return (
    <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.warningSoft }}>
      <Icon name="alert-triangle" size={18} color={c.warning} />
      <Text variant="small" color={c.warning} style={{ flex: 1 }}>
        {t('calendar.conflict.with', { name, time: `${f.relativeDay(other.date)} ${f.time(other.startTime!)}–${f.time(endTimeOf(other.startTime!, other.durationMin))}` })}
      </Text>
    </View>
  );
}
