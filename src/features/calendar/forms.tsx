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
import { Chip, ChipRow, Field, Icon, Text } from '@/ui/kit';
import { PressableScale } from '@/ui/motion';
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
    <View style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <ChipRow>
            {durations.map((m) => (
              <Chip key={m} label={f.duration(m)} selected={dur === m && !open} onPress={() => { onChange(m); setOpen(false); setText(String(m)); }} />
            ))}
          </ChipRow>
        </View>
        <Chip icon="edit-2" label="" a11y={t('calendar.form.durationOther')} selected={open || custom} onPress={() => setOpen(true)} />
      </View>
      {open || custom ? (
        <Field
          accessibilityLabel={t('calendar.form.minutes')}
          value={text}
          keyboardType="number-pad"
          onChangeText={(v) => {
            setText(v);
            onChange(parseInt(v, 10) > 0 ? parseInt(v, 10) : 0);
          }}
          placeholder={t('calendar.form.minutes')}
          style={{ maxWidth: 160 }}
        />
      ) : null}
    </View>
  );
}

/** Today / Tomorrow / typed date, start time and duration. */
export function WhenFields({ value, onChange, showDate = true }: { value: WhenDraft; onChange: (v: WhenDraft) => void; showDate?: boolean }) {
  const t = useT();
  const f = useFormat();
  const days = [today(), addDays(today(), 1)];
  const [other, setOther] = useState(!days.includes(value.date));
  const time = parseTime(value.time);
  const patch = (x: Partial<WhenDraft>) => onChange({ ...value, ...x });
  return (
    <View style={{ gap: space.md }}>
      {showDate ? (
        <View style={{ gap: space.sm }}>
          <View style={row}>
            {days.map((d) => (
              <Chip key={d} label={f.relativeDay(d)} selected={value.date === d && !other} onPress={() => { patch({ date: d }); setOther(false); }} />
            ))}
            <Chip label={t('calendar.form.date')} icon="calendar" selected={other} onPress={() => setOther(true)} />
          </View>
          {other ? (
            <Field accessibilityLabel={t('calendar.form.date')} value={value.date} onChangeText={(date) => patch({ date })} placeholder="YYYY-MM-DD" error={isValidDate(value.date) ? undefined : t('calendar.form.dateError')} style={{ maxWidth: 200 }} />
          ) : null}
        </View>
      ) : null}
      <Field
        accessibilityLabel={t('calendar.form.startTime')}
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

/** Seven equal pills so the week never wraps. */
export function WeekdayChips({ value, onChange }: { value: number[]; onChange: (w: number[]) => void }) {
  const f = useFormat();
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      {[1, 2, 3, 4, 5, 6, 7].map((w) => {
        const on = value.includes(w);
        return (
          <PressableScale
            key={w}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            scaleTo={0.93}
            onPress={() => onChange(on ? value.filter((x) => x !== w) : [...value, w])}
            style={{ flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, borderWidth: 1.5, backgroundColor: on ? c.accentSoft : c.surfaceAlt, borderColor: on ? c.accent : 'transparent' }}>
            <Text variant="label" color={on ? c.accent : c.text}>
              {f.weekday(w, 'short')}
            </Text>
          </PressableScale>
        );
      })}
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
