import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';

import { remove, save, transaction, useFirst, useQuery } from '@/db/db';
import type { Attendance, AttendanceStatus, HomeworkStatus, Lesson, LessonStatus, Student, SyllabusItem } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { type Charge, lessonCharges } from '@/domain/charges';
import { addDays, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { durationChips, lessonCountFor, parseMoney, resolveRate } from '@/domain/money';
import { useT } from '@/i18n';
import { fold } from '@/i18n/search';
import { celebrate } from '@/ui/celebrate';
import { Avatar, Button, Chip, ChipRow, Field, Icon, Segmented, Sheet, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';
import { LessonCountField } from '@/features/money/LessonCount';

import { type Owner, ownerCols, useOwners } from './data';
import { celebrationFor } from './milestones';
import { OwnerPicker } from './OwnerPicker';
import { clip, completionLessonId, isValidDate, nextAttendance, parseTime, rateFromText } from './schedule';
import { closeSheet, confirmDestructive, tapHaptic } from './util';

export interface Draft {
  owner: Owner | null;
  date: string;
  time: string; // '' = not set
  duration: number | null; // null = settings default
  count: number | null; // lesson billing: lessons taught; null = derive from `duration` (or 1)
  topic: string;
  notes: string;
  homework: string;
  status: LessonStatus;
  billable: boolean;
  rate: string | null; // null = follow the resolved rate
  hw?: HomeworkStatus | null; // new status for the previous lesson's homework; undefined = unchanged
  att: Record<string, AttendanceStatus>;
}

const HW: HomeworkStatus[] = ['done', 'partial', 'missed'];
const ATT_ICON = { present: 'check', late: 'clock', absent: 'x', excused: 'minus-circle' } as const;
const lc = (s: string) => fold(s.trim());

/** `eventKey` = scheduled session this new lesson completes (stored as `event_key`; the owner is then fixed). */
export function LogForm({ init, lesson, eventKey }: { init: Draft; lesson?: Lesson; eventKey?: string }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const settings = useSettings();
  const allOwners = useOwners();
  const owners = allOwners ?? [];
  const [d, setD] = useState(init);
  const patch = (x: Partial<Draft>) => setD((s) => ({ ...s, ...x }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const t0 = today();
  const y0 = addDays(t0, -1);
  const [showDate, setShowDate] = useState(init.date !== t0 && init.date !== y0);
  const [customOpen, setCustomOpen] = useState(false);
  const [minText, setMinText] = useState(String(init.duration ?? settings.lessonMinutes));
  const [open, setOpen] = useState({ time: !!init.time, notes: !!init.notes, homework: !!init.homework }); // optional fields stay collapsed until asked for
  const [billOpen, setBillOpen] = useState(false);

  const { owner } = d;
  const group = owner?.kind === 'group';
  const col = group ? 'group_id' : 'student_id';
  const oid = owner?.id ?? '';
  const lessonId = lesson?.id ?? '';

  // Picking "+ New student" opens another sheet; auto-select whoever appears when we come back.
  const known = useRef<Set<string>>(null);
  useEffect(() => {
    if (!known.current || d.owner) return;
    const fresh = owners.find((o) => !known.current!.has(o.id));
    if (fresh) {
      known.current = null;
      setD((s) => ({ ...s, owner: fresh }));
    }
  }, [owners, d.owner]);

  const prev = useFirst<Lesson>(
    `SELECT * FROM lessons WHERE deleted = 0 AND ${col} = ? AND status = 'done' AND date <= ? AND id <> ?
     ORDER BY date DESC, COALESCE(start_time, '') DESC, created_at DESC LIMIT 1`,
    [oid, d.date, lessonId],
  );
  const items = useQuery<SyllabusItem>(
    `SELECT * FROM syllabus_items WHERE deleted = 0 AND ${col} = ? AND (covered_on IS NULL OR lesson_id = ?) ORDER BY position`,
    [oid, lessonId],
  );
  const recent = useQuery<{ topic: string }>(
    `SELECT topic FROM lessons WHERE deleted = 0 AND ${col} = ? AND topic <> '' GROUP BY topic ORDER BY MAX(date) DESC LIMIT 12`,
    [oid],
  );
  const people = useQuery<Pick<Student, 'id' | 'name' | 'color' | 'avatar'>>(
    `SELECT id, name, color, avatar FROM students WHERE deleted = 0 AND (
       (archived = 0 AND id IN (SELECT student_id FROM group_members WHERE group_id = ? AND deleted = 0))
       OR id IN (SELECT student_id FROM attendance WHERE lesson_id = ? AND deleted = 0)) ORDER BY name`,
    [group ? oid : '', lessonId],
  );
  const attRows = useQuery<Attendance>('SELECT * FROM attendance WHERE lesson_id = ? AND deleted = 0', [lessonId]);
  const attStatus = (id: string): AttendanceStatus => d.att[id] ?? attRows?.find((r) => r.student_id === id)?.status ?? 'present';

  // Nothing renders until every query answered, so late rows never push the form down.
  const ready = !!allOwners && prev !== undefined && items !== undefined && recent !== undefined && people !== undefined && attRows !== undefined;

  const byLesson = lesson ? lesson.lesson_count !== null : settings.billingUnit === 'lesson'; // an old hourly lesson stays hourly
  const count = d.count ?? (d.duration ? lessonCountFor(d.duration, settings.lessonMinutes) : 1);
  const dur = byLesson ? count * settings.lessonMinutes : (d.duration ?? settings.lessonMinutes);
  const chips = durationChips(settings.durations, settings.lessonMinutes);
  const valid = !!owner && isValidDate(d.date) && (!d.time.trim() || parseTime(d.time) !== null) && dur > 0;

  const resolved = owner ? resolveRate(owner.kind === 'student' ? owner : null, group ? owner : null, settings.defaultRateCents) : 0;
  const rate = d.rate === null ? resolved : rateFromText(d.rate, parseMoney, resolved);
  const perStudent = group && owner.billing === 'per_student';
  // The preview is the same engine that bills the saved lesson: charge the would-be lesson with its attendance.
  const charges: Charge[] = owner
    ? lessonCharges(
        { student_id: group ? null : owner.id, group_id: group ? owner.id : null, duration_min: dur, lesson_count: byLesson ? count : null, status: d.status, billable: d.billable ? 1 : 0, rate_cents: rate },
        { billing: owner.billing ?? undefined, attendance: (people ?? []).map((p) => ({ student_id: p.id, status: attStatus(p.id) })) },
      )
    : [];
  const headcount = charges.length;
  const total = charges.reduce((sum, c) => sum + c.cents, 0);
  const amount = byLesson ? t('money.lesson.n', { count }) : f.duration(dur);

  const typed = lc(d.topic);
  const covered = typed ? items?.find((i) => lc(i.title) === typed) : undefined;
  const nextUp = items?.[0];
  const pool = [...new Set([...(items ?? []).map((i) => i.title), ...(recent ?? []).map((r) => r.topic)])];
  const suggestions = typed
    ? pool.filter((s) => lc(s).includes(typed) && lc(s) !== typed).slice(0, 4)
    : pool.filter((s) => s !== nextUp?.title).slice(0, 3);

  async function submit() {
    if (!valid || saving || !owner) return;
    setSaving(true);
    setError('');
    try {
      await transaction(async () => {
        const id = await save('lessons', {
          id: lesson?.id ?? (eventKey ? completionLessonId(eventKey) : undefined),
          ...ownerCols(owner),
          date: d.date,
          start_time: parseTime(d.time),
          duration_min: dur,
          topic: d.topic.trim(),
          notes: d.notes.trim(),
          homework: d.homework.trim(),
          status: d.status,
          billable: d.billable ? 1 : 0,
          rate_cents: rate,
          lesson_count: byLesson ? count : null,
          ...(eventKey && !lesson ? { event_key: eventKey } : null),
        });
        if (group) {
          for (const p of people ?? []) await save('attendance', { id: `${id}:${p.id}`, lesson_id: id, student_id: p.id, status: attStatus(p.id) });
        }
        if (d.hw !== undefined && prev) await save('lessons', { id: prev.id, date: prev.date, homework_status: d.hw });
        for (const item of items ?? []) {
          if (item.id === covered?.id) await save('syllabus_items', { id: item.id, covered_on: d.date, lesson_id: id });
          else if (item.lesson_id === id) await save('syllabus_items', { id: item.id, covered_on: null, lesson_id: null });
        }
      });
      tapHaptic();
      if (!lesson && d.status === 'done') void celebrationFor(owner.name, { col, id: oid }, !!covered).then(celebrate);
      closeSheet();
    } catch (e) {
      setError(t('capture.log.saveError', { error: String(e) }));
      setSaving(false);
    }
  }

  async function del() {
    if (!lesson || !(await confirmDestructive(t('capture.log.deleteTitle'), t('capture.log.deleteBody'), t('common.actions.delete'), t('common.actions.cancel')))) return;
    await transaction(async () => {
      await remove('lessons', lesson.id);
      for (const a of attRows ?? []) await remove('attendance', a.id);
      for (const item of items ?? []) if (item.lesson_id === lesson.id) await save('syllabus_items', { id: item.id, covered_on: null, lesson_id: null });
    });
    closeSheet();
  }

  const hwShown = d.hw !== undefined ? d.hw : (prev?.homework_status ?? null);
  const status = d.status;
  const closed = (['time', 'notes', 'homework'] as const).filter((k) => !open[k]);
  const summary = !d.billable
    ? t('capture.log.notBilled')
    : rate === 0
      ? t('capture.log.noRate')
      : perStudent
        ? t('capture.log.summaryPerStudent', { count: headcount, duration: amount, rate: f.money(rate, settings.currency), total: f.money(total, settings.currency) })
        : t('capture.log.summary', { duration: amount, rate: f.money(rate, settings.currency), total: f.money(total, settings.currency) });

  return (
    <Sheet
      stable
      title={t(lesson ? 'capture.log.titleEdit' : 'capture.log.titleNew')}
      onClose={closeSheet}
      primary={{ label: t('common.actions.save'), onPress: submit, disabled: !valid, loading: saving }}>
      {ready ? (
        <>
          <OwnerPicker
            owners={owners}
            value={owner}
            locked={!!lesson || !!eventKey}
            onChange={(o) => patch({ owner: o, rate: lesson ? d.rate : null })}
            onNew={() => {
              known.current = new Set(owners.map((o) => o.id));
              router.push('/student-form');
            }}
          />

          {owner && prev ? (
            <View style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.bg }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                <Icon name="clock" size={16} color={c.muted} />
                <Text variant="small" color={c.muted}>
                  {f.relativeDay(prev.date)}
                </Text>
                {prev.topic ? (
                  <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                    {prev.topic}
                  </Text>
                ) : null}
              </View>
              {prev.homework ? (
                <>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                    <Icon name="book-open" size={16} color={c.muted} />
                    <Text variant="small" numberOfLines={2} style={{ flex: 1 }}>
                      {prev.homework}
                    </Text>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
                    {HW.map((s) => (
                      <Chip key={s} label={t(`capture.hw.${s}`)} selected={hwShown === s} onPress={() => patch({ hw: hwShown === s ? null : s })} />
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {owner ? (
            <View style={{ gap: space.sm }}>
              <Field accessibilityLabel={t('capture.log.topic')} value={d.topic} onChangeText={(topic) => patch({ topic })} placeholder={t('capture.log.topic')} autoFocus={!lesson} />
              <ChipRow>
                {!typed && nextUp ? <Chip icon="arrow-right" label={clip(nextUp.title)} onPress={() => patch({ topic: nextUp.title })} /> : null}
                {suggestions.map((s) => (
                  <Chip key={s} label={clip(s)} onPress={() => patch({ topic: s })} />
                ))}
              </ChipRow>
            </View>
          ) : null}

          <View style={{ gap: space.sm }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              <Chip label={t('common.days.today')} selected={d.date === t0 && !showDate} onPress={() => { patch({ date: t0 }); setShowDate(false); }} />
              <Chip label={t('common.days.yesterday')} selected={d.date === y0 && !showDate} onPress={() => { patch({ date: y0 }); setShowDate(false); }} />
              <Chip label={t('capture.log.date')} icon="calendar" selected={showDate} onPress={() => setShowDate(true)} />
            </View>
            {showDate ? (
              <Field accessibilityLabel={t('capture.log.date')} value={d.date} onChangeText={(date) => patch({ date })} placeholder="YYYY-MM-DD" error={isValidDate(d.date) ? undefined : t('capture.log.dateError')} style={{ maxWidth: 200 }} />
            ) : null}
            {byLesson ? (
              <LessonCountField value={count} onChange={(n) => patch({ count: n })} />
            ) : (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
                  <View style={{ flexShrink: 1, minWidth: 0 }}>
                    <ChipRow>
                      {chips.map((m) => (
                        <Chip key={m} label={f.duration(m)} selected={dur === m && !customOpen && chips.includes(dur)} onPress={() => { patch({ duration: m }); setCustomOpen(false); setMinText(String(m)); }} />
                      ))}
                    </ChipRow>
                  </View>
                  <Chip icon="edit-2" label="" a11y={t('capture.log.durationOther')} selected={customOpen || !chips.includes(dur)} onPress={() => setCustomOpen(true)} />
                </View>
                {customOpen || !chips.includes(dur) ? (
                  <Field
                    accessibilityLabel={t('capture.log.minutes')}
                    value={minText}
                    keyboardType="number-pad"
                    onChangeText={(v) => {
                      setMinText(v);
                      patch({ duration: parseInt(v, 10) > 0 ? parseInt(v, 10) : 0 });
                    }}
                    placeholder={t('capture.log.minutes')}
                    style={{ maxWidth: 160 }}
                  />
                ) : null}
              </>
            )}
          </View>

          {open.time ? (
            <Field
              accessibilityLabel={t('capture.log.time')}
              value={d.time}
              onChangeText={(time) => patch({ time })}
              onBlur={() => parseTime(d.time) && patch({ time: parseTime(d.time)! })}
              placeholder={t('capture.log.timePlaceholder')}
              keyboardType="numbers-and-punctuation"
              autoFocus={!d.time}
              error={!d.time.trim() || parseTime(d.time) ? undefined : t('capture.log.timeError')}
              style={{ maxWidth: 200 }}
            />
          ) : null}
          {open.notes ? <Field accessibilityLabel={t('capture.log.notes')} value={d.notes} onChangeText={(notes) => patch({ notes })} placeholder={t('capture.log.notes')} multiline autoFocus={!d.notes} /> : null}
          {open.homework ? <Field accessibilityLabel={t('capture.log.homework')} value={d.homework} onChangeText={(homework) => patch({ homework })} placeholder={t('capture.log.homework')} multiline autoFocus={!d.homework} /> : null}
          {closed.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
              {closed.map((k) => (
                <Chip key={k} icon="plus" label={t(`capture.log.${k}`)} onPress={() => setOpen((s) => ({ ...s, [k]: true }))} />
              ))}
            </View>
          ) : null}

          {group ? (
            <View style={{ gap: space.xs }}>
              <Text variant="label" color={c.muted}>
                {t('capture.log.attendance')}
              </Text>
              {people && !people.length ? (
                <Text variant="small" color={c.muted}>
                  {t('capture.log.noMembers')}
                </Text>
              ) : null}
              {(people ?? []).map((p) => {
                const s = attStatus(p.id);
                const cycle = () => patch({ att: { ...d.att, [p.id]: nextAttendance(s) } });
                return (
                  <Pressable
                    key={p.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${p.name}: ${t(`capture.attendance.${s}`)}`}
                    onPress={cycle}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52 }}>
                    <Avatar name={p.name} avatar={p.avatar} seed={p.id} color={p.color} size={32} />
                    <Text style={{ flex: 1 }} numberOfLines={1}>
                      {p.name}
                    </Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: s === 'present' ? c.accentSoft : c.surfaceAlt }}>
                      <Icon name={ATT_ICON[s]} size={15} color={s === 'present' ? c.accent : s === 'absent' ? c.danger : c.muted} />
                      <Text variant="label" color={s === 'present' ? c.accent : s === 'absent' ? c.danger : c.text}>
                        {t(`capture.attendance.${s}`)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          {owner ? (
            <View style={{ gap: space.md }}>
              <Segmented<LessonStatus>
                value={status}
                onChange={(s) => patch({ status: s })}
                options={[
                  { value: 'done', label: t('capture.status.done') },
                  { value: 'no_show', label: t('capture.status.no_show') },
                  { value: 'cancelled', label: t('capture.status.cancelled') },
                ]}
              />
              {status === 'cancelled' ? (
                <Text color={c.muted}>{t('capture.log.notCharged')}</Text>
              ) : (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${summary}, ${t(byLesson ? 'money.rate.perLesson' : 'capture.log.rate')}`}
                    accessibilityState={{ expanded: billOpen }}
                    onPress={() => setBillOpen((v) => !v)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
                    <Text variant="bodyStrong" tabular color={d.billable && rate === 0 ? c.warning : c.text} style={{ flex: 1 }}>
                      {summary}
                    </Text>
                    <Icon name={billOpen ? 'chevron-up' : 'edit-2'} size={18} color={c.muted} />
                  </Pressable>
                  {billOpen ? (
                    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: space.md }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label={t(byLesson ? 'money.rate.perLesson' : 'capture.log.rate')}
                          value={d.rate ?? (rate ? String(rate / 100) : '')}
                          onChangeText={(rate) => patch({ rate })}
                          keyboardType="decimal-pad"
                          placeholder="0"
                        />
                      </View>
                      <Chip label={t('capture.log.billable')} icon={d.billable ? 'check' : undefined} selected={d.billable} onPress={() => patch({ billable: !d.billable })} />
                    </View>
                  ) : null}
                </>
              )}
            </View>
          ) : null}

          {error ? <Text color={c.danger}>{error}</Text> : null}
          {lesson ? <Button kind="danger" icon="trash-2" label={t('capture.log.delete')} onPress={del} /> : null}
        </>
      ) : null}
    </Sheet>
  );
}
