import { useEffect, useRef, useState } from 'react';

import { remove, save, transaction, useFirst, useQuery } from '@/db/db';
import type { Attendance, AttendanceStatus, HomeworkStatus, Lesson, LessonStatus, Student, SyllabusItem } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { type Charge, lessonCharges } from '@/domain/charges';
import { addDays, nowTime, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { durationChips, lessonCountFor, parseMoney, resolveRate } from '@/domain/money';
import { scheduleOneOff, scheduleWeekly } from '@/features/calendar/actions';
import { ConflictNote, NO_REPEAT, RepeatFields, type RepeatDraft, repeatOf, useDraftConflict } from '@/features/calendar/forms';
import { LessonCountField } from '@/features/money';
import { typedAmount } from '@/features/money/amount';
import { LockGate } from '@/features/privacy/Lock';
import { useT } from '@/i18n';
import { fold } from '@/i18n/search';
import { closeModal, openModal } from '@/nav';
import { Avatar, Button, Card, celebrate, Chip, closeSheet, confirm, DateField, Field, Fill, Icon, type IconName, Row, ScrollRow, Segmented, Sheet, Stack, Text, TimeField, Toggle } from '@/ui/kit';

import { type Owner, ownerCols, useOwners } from './data';
import { celebrationFor } from './milestones';
import { OwnerPicker } from './OwnerPicker';
import { clip, completionLessonId, nextAttendance, rateFromText, saveKind, seriesSessionKey } from './schedule';
import { defaultTime } from './util';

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
const ATT_ICON: Record<AttendanceStatus, IconName> = { present: 'check', late: 'clock', absent: 'x', excused: 'minus-circle' };
const lc = (s: string) => fold(s.trim());

// "New student" opens another sheet and this one unmounts: remember who existed, then select whoever is new on return.
let knownOwners: Set<string> | null = null;

/**
 * One sheet logs a lesson and plans one: a future date/time saves a one-off session instead, "Repeat weekly" a series.
 * `eventKey` = scheduled session this new lesson completes (stored as `event_key`; the owner is then fixed).
 */
export function LogForm({ init, lesson, eventKey }: { init: Draft; lesson?: Lesson; eventKey?: string }) {
  const t = useT();
  const f = useFormat();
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
  const [askDate, setAskDate] = useState(false); // the Date chip was tapped: open the picker right away
  const [customOpen, setCustomOpen] = useState(false);
  const [minText, setMinText] = useState(String(init.duration ?? settings.lessonMinutes));
  const [open, setOpen] = useState({ time: !!init.time, notes: !!init.notes, homework: !!init.homework }); // optional fields stay collapsed until asked for
  const [billOpen, setBillOpen] = useState(false);
  const [repeat, setRepeat] = useState<RepeatDraft>(NO_REPEAT);

  const { owner } = d;
  const group = owner?.kind === 'group';
  const col = group ? 'group_id' : 'student_id';
  const oid = owner?.id ?? '';
  const lessonId = lesson?.id ?? '';

  const known = useRef(knownOwners);
  useEffect(() => {
    knownOwners = null;
  }, []);
  useEffect(() => {
    if (!known.current || !allOwners || d.owner) return;
    const fresh = allOwners.find((o) => !known.current!.has(o.id));
    known.current = null;
    if (fresh) setD((s) => ({ ...s, owner: fresh }));
  }, [allOwners, d.owner]);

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
  // An existing lesson keeps its own attendees (members who joined later were never billed for it); a new one takes the current active members.
  const people = useQuery<Pick<Student, 'id' | 'name' | 'color' | 'avatar'>>(
    `SELECT id, name, color, avatar FROM students WHERE deleted = 0 AND (
       (archived = 0 AND id IN (SELECT student_id FROM group_members WHERE group_id = ?1 AND deleted = 0)
         AND NOT EXISTS (SELECT 1 FROM attendance WHERE lesson_id = ?2 AND deleted = 0))
       OR id IN (SELECT student_id FROM attendance WHERE lesson_id = ?2 AND deleted = 0)) ORDER BY name`,
    [group ? oid : '', lessonId],
  );
  const attRows = useQuery<Attendance>('SELECT * FROM attendance WHERE lesson_id = ? AND deleted = 0', [lessonId]);
  const attStatus = (id: string): AttendanceStatus => d.att[id] ?? attRows?.find((r) => r.student_id === id)?.status ?? 'present';

  // Nothing renders until every query answered, so late rows never push the form down.
  const ready = !!allOwners && prev !== undefined && items !== undefined && recent !== undefined && people !== undefined && attRows !== undefined;

  const byLesson = lesson ? lesson.lesson_count !== null : settings.billingUnit === 'lesson'; // an old hourly lesson stays hourly
  const count = d.count ?? (d.duration ? lessonCountFor(d.duration, settings.lessonMinutes) : 1);
  // Editing an unchanged count keeps the stored minutes (the lesson length setting may have changed since).
  const dur = byLesson ? (lesson && count === lesson.lesson_count ? lesson.duration_min : count * settings.lessonMinutes) : (d.duration ?? settings.lessonMinutes);
  const chips = durationChips(settings.durations, settings.lessonMinutes);
  const kind = saveKind({ editing: !!lesson || !!eventKey, date: d.date, time: d.time, repeat: repeat.on }, { date: t0, time: nowTime() });
  const planning = kind === 'event' || kind === 'series';
  const needsTime = kind !== 'lesson'; // a session has a start time
  const { weekdays, until } = repeatOf(repeat, d.date);
  const valid = !!owner && dur > 0 && (!needsTime || !!d.time) && (!repeat.on || weekdays.length > 0);
  const clash = useDraftConflict({ date: d.date, time: d.time, durationMin: dur, weekdays: repeat.on ? weekdays : undefined, endsOn: until });
  const fillTime = () => {
    patch({ time: defaultTime() });
    setOpen((o) => ({ ...o, time: true }));
  };
  const setDate = (date: string) => {
    patch({ date });
    if (date > t0 && !d.time) fillTime();
  };

  const resolved = owner ? resolveRate(owner.kind === 'student' ? owner : null, group ? owner : null, settings.defaultRateCents) : 0;
  const rate = d.rate === null ? resolved : rateFromText(d.rate, parseMoney, resolved);
  // A group lesson snapshots the group's mode when first logged (like the rate); editing keeps it, even if the group switched since.
  const billing = group ? (lesson?.billing ?? owner.billing) : null;
  const perStudent = billing === 'per_student';
  // The preview is the same engine that bills the saved lesson: charge the would-be lesson with its attendance.
  const charges: Charge[] = owner
    ? lessonCharges(
        { student_id: group ? null : owner.id, group_id: group ? owner.id : null, duration_min: dur, lesson_count: byLesson ? count : null, status: d.status, billable: d.billable ? 1 : 0, rate_cents: rate, billing },
        { attendance: (people ?? []).map((p) => ({ student_id: p.id, status: attStatus(p.id) })) },
      )
    : [];
  const headcount = charges.length;
  const total = charges.reduce((sum, c) => sum + c.cents, 0);
  const amount = byLesson ? t('money.lesson.n', { count }) : f.duration(dur);

  const typed = lc(d.topic);
  const covered = typed ? items?.find((i) => lc(i.title) === typed) : undefined;
  const nextUp = items?.[0];
  const pool = [...new Set([...(items ?? []).map((i) => i.title), ...(recent ?? []).map((r) => r.topic)])];
  const suggestions = typed ? pool.filter((s) => lc(s).includes(typed) && lc(s) !== typed).slice(0, 4) : pool.filter((s) => s !== nextUp?.title).slice(0, 3);

  async function submit() {
    if (!valid || saving || !owner) return;
    setSaving(true);
    setError('');
    try {
      await transaction(async () => {
        const cols = ownerCols(owner);
        const slots = kind === 'series' || kind === 'lesson+series' ? await scheduleWeekly({ ...cols, weekdays, startTime: d.time, durationMin: dur }, d.date, until) : undefined;
        if (kind === 'event') await scheduleOneOff(cols, { date: d.date, startTime: d.time, durationMin: dur });
        if (planning) return;
        const key = eventKey ?? (slots && seriesSessionKey(slots, d.date));
        const id = await save('lessons', {
          id: lesson?.id ?? (key ? completionLessonId(key) : undefined),
          ...cols,
          date: d.date,
          start_time: d.time || null,
          duration_min: dur,
          topic: d.topic.trim(),
          notes: d.notes.trim(),
          homework: d.homework.trim(),
          status: d.status,
          billable: d.billable ? 1 : 0,
          rate_cents: rate,
          lesson_count: byLesson ? count : null,
          billing,
          ...(key && !lesson ? { event_key: key } : null),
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
      if (!lesson && !planning && d.status === 'done') void celebrationFor(owner.name, { col, id: oid }, !!covered, byLesson ? count : 1).then(celebrate);
      closeSheet();
    } catch (e) {
      setError(t('capture.log.saveError', { error: String(e) }));
      setSaving(false);
    }
  }

  async function del() {
    if (!lesson || !(await confirm({ title: t('capture.log.deleteTitle'), body: t('capture.log.deleteBody'), confirmLabel: t('common.actions.delete'), danger: true }))) return;
    await transaction(async () => {
      await remove('lessons', lesson.id);
      for (const a of attRows ?? []) await remove('attendance', a.id);
      for (const item of items ?? []) if (item.lesson_id === lesson.id) await save('syllabus_items', { id: item.id, covered_on: null, lesson_id: null });
    });
    closeSheet();
  }

  const hwShown = d.hw !== undefined ? d.hw : (prev?.homework_status ?? null);
  const status = d.status;
  const summary = !d.billable
    ? t('capture.log.notBilled')
    : rate === 0
      ? t('capture.log.noRate')
      : perStudent
        ? t('capture.log.summaryPerStudent', { count: headcount, duration: amount, rate: f.money(rate, settings.currency), total: f.money(total, settings.currency) })
        : t('capture.log.summary', { duration: amount, rate: f.money(rate, settings.currency), total: f.money(total, settings.currency) });
  const rateLabel = t(byLesson ? 'money.rate.perLesson' : 'capture.log.rate');
  const customDur = customOpen || !chips.includes(dur);
  const optional = (['time', 'notes', 'homework'] as const).filter((k) => !planning && !(k === 'time' && needsTime)); // a session's time is always asked for

  return (
    <Sheet stable title={t(lesson ? 'capture.log.titleEdit' : planning ? 'capture.log.titlePlan' : 'capture.log.titleNew')} onClose={closeModal} primary={{ label: t(planning ? 'capture.log.plan' : 'common.actions.save'), onPress: submit, disabled: !valid, loading: saving }}>
      {ready ? (
        <>
          <OwnerPicker
            owners={owners}
            value={owner}
            locked={!!lesson || !!eventKey}
            onChange={(o) => patch({ owner: o, rate: lesson ? d.rate : null })}
            onNew={() => {
              knownOwners = new Set(owners.map((o) => o.id));
              openModal('/student-form');
            }}
          />

          {owner && prev && !planning ? (
            <Card tone="page" pad="md" radius="md">
              <Stack gap="sm">
                <Row>
                  <Icon name="clock" size={16} tone="muted" />
                  <Text variant="small" tone="muted">
                    {f.relativeDay(prev.date)}
                  </Text>
                  {prev.topic ? (
                    <Fill>
                      <Text variant="bodyStrong" lines={1}>
                        {prev.topic}
                      </Text>
                    </Fill>
                  ) : null}
                </Row>
                {prev.homework ? (
                  <>
                    <Row>
                      <Icon name="book-open" size={16} tone="muted" />
                      <Fill>
                        <Text variant="small" lines={2}>
                          {prev.homework}
                        </Text>
                      </Fill>
                    </Row>
                    <Row wrap>
                      {HW.map((s) => (
                        <Chip key={s} label={t(`capture.hw.${s}`)} selected={hwShown === s} onClick={() => patch({ hw: hwShown === s ? null : s })} />
                      ))}
                    </Row>
                  </>
                ) : null}
              </Stack>
            </Card>
          ) : null}

          {owner && !planning ? (
            <Stack gap="sm">
              <Field aria-label={t('capture.log.topic')} value={d.topic} onChangeText={(topic) => patch({ topic })} placeholder={t('capture.log.topic')} autoFocus={!lesson} />
              <ScrollRow>
                {!typed && nextUp ? <Chip icon="arrow-right" label={clip(nextUp.title)} onClick={() => patch({ topic: nextUp.title })} /> : null}
                {suggestions.map((s) => (
                  <Chip key={s} label={clip(s)} onClick={() => patch({ topic: s })} />
                ))}
              </ScrollRow>
            </Stack>
          ) : null}

          <Stack gap="sm">
            <Row minHeight="field">
              <Chip label={t('common.days.today')} selected={d.date === t0 && !showDate} onClick={() => { setDate(t0); setShowDate(false); setAskDate(false); }} />
              <Chip label={t('common.days.yesterday')} selected={d.date === y0 && !showDate} onClick={() => { setDate(y0); setShowDate(false); setAskDate(false); }} />
              {showDate ? (
                <Fill>
                  <DateField aria-label={t('capture.log.date')} value={d.date} onChange={setDate} autoOpen={askDate} />
                </Fill>
              ) : (
                <Chip label={t('capture.log.date')} icon="calendar" onClick={() => { setShowDate(true); setAskDate(true); }} />
              )}
            </Row>
            {byLesson ? (
              <LessonCountField value={count} onChange={(n) => patch({ count: n })} />
            ) : (
              <>
                <Row>
                  <Stack>
                    <ScrollRow>
                      {chips.map((m) => (
                        <Chip key={m} label={f.duration(m)} selected={dur === m && !customDur} onClick={() => { patch({ duration: m }); setCustomOpen(false); setMinText(String(m)); }} />
                      ))}
                    </ScrollRow>
                  </Stack>
                  <Chip icon="edit-2" label="" a11y={t('capture.log.durationOther')} selected={customDur} onClick={() => setCustomOpen(true)} />
                </Row>
                {customDur ? (
                  <Stack maxWidth="field">
                    <Field
                      aria-label={t('capture.log.minutes')}
                      type="number"
                      inputMode="numeric"
                      min={1}
                      value={minText}
                      onChangeText={(v) => {
                        setMinText(v);
                        patch({ duration: parseInt(v, 10) > 0 ? parseInt(v, 10) : 0 });
                      }}
                      placeholder={t('capture.log.minutes')}
                    />
                  </Stack>
                ) : null}
              </>
            )}
          </Stack>

          {group && !planning ? (
            <Stack gap="xs">
              <Text variant="label" tone="muted">
                {t('capture.log.attendance')}
              </Text>
              {people && !people.length ? (
                <Text variant="small" tone="muted">
                  {t('capture.log.noMembers')}
                </Text>
              ) : null}
              {(people ?? []).map((p) => {
                const s = attStatus(p.id);
                return (
                  <Row key={p.id} gap="md" minHeight="lg">
                    <Avatar name="" avatar={p.avatar} seed={p.id} color={p.color} size={32} />
                    <Fill>
                      <Text lines={1}>{p.name}</Text>
                    </Fill>
                    <Chip
                      wide
                      icon={ATT_ICON[s]}
                      label={t(`capture.attendance.${s}`)}
                      a11y={`${p.name}: ${t(`capture.attendance.${s}`)}`}
                      selected={s === 'present'}
                      tone={s === 'absent' ? 'danger' : undefined}
                      onClick={() => patch({ att: { ...d.att, [p.id]: nextAttendance(s) } })}
                    />
                  </Row>
                );
              })}
            </Stack>
          ) : null}

          {owner && !planning ? (
            <Stack gap="md">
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
                <Text tone="muted">{t('capture.log.notCharged')}</Text>
              ) : (
                <>
                  <Card as="button" tone="alt" pad="md" radius="md" aria-expanded={billOpen} aria-label={`${summary}, ${rateLabel}`} onClick={() => setBillOpen((v) => !v)}>
                    <Row gap="md">
                      <Fill>
                        <Text variant="bodyStrong" tabular tone={d.billable && rate === 0 ? 'warning' : undefined}>
                          {summary}
                        </Text>
                      </Fill>
                      <Icon name={billOpen ? 'chevron-up' : 'edit-2'} size={18} tone="muted" />
                    </Row>
                  </Card>
                  {billOpen ? (
                    <Row align="end" gap="md">
                      <Fill>
                        <LockGate>
                          <Field label={rateLabel} type="text" inputMode="decimal" value={d.rate ?? (rate ? typedAmount(rate) : '')} onChangeText={(r) => patch({ rate: r })} placeholder="0" />
                        </LockGate>
                      </Fill>
                      <Toggle label={t('capture.log.billable')} value={d.billable} onChange={(billable) => patch({ billable })} />
                    </Row>
                  ) : null}
                </>
              )}
            </Stack>
          ) : null}

          {owner ? (
            <Stack gap="sm">
              {optional.length ? (
                <Row wrap>
                  {optional.map((k) => (
                    <Chip
                      key={k}
                      icon="plus"
                      label={t(`capture.log.${k}`)}
                      selected={open[k]}
                      onClick={() => {
                        if (open[k] && d[k]) return; // typed content is never hidden by a stray tap (time: the field's clear button removes it)
                        setOpen((o) => ({ ...o, [k]: !o[k] }));
                        if (!open[k] && k === 'time' && !d.time) patch({ time: defaultTime() });
                      }}
                    />
                  ))}
                </Row>
              ) : null}
              {open.time || needsTime ? (
                <TimeField
                  aria-label={t('capture.log.time')}
                  value={d.time || null}
                  onChange={(time) => {
                    patch({ time: time ?? '' });
                    if (!time) setOpen((o) => ({ ...o, time: false }));
                  }}
                  clearable={!needsTime}
                />
              ) : null}
              {open.notes && !planning ? <Field aria-label={t('capture.log.notes')} value={d.notes} onChangeText={(notes) => patch({ notes })} placeholder={t('capture.log.notes')} multiline rows={3} autoFocus={!d.notes} /> : null}
              {open.homework && !planning ? <Field aria-label={t('capture.log.homework')} value={d.homework} onChangeText={(homework) => patch({ homework })} placeholder={t('capture.log.homework')} multiline rows={3} autoFocus={!d.homework} /> : null}
            </Stack>
          ) : null}

          {owner && !lesson && !eventKey ? (
            <RepeatFields
              date={d.date}
              value={repeat}
              onChange={(r) => {
                setRepeat(r);
                if (r.on && !d.time) fillTime();
              }}
            />
          ) : null}

          {error ? (
            <Text tone="danger" role="alert">
              {error}
            </Text>
          ) : null}
          {owner && (planning || repeat.on) ? <ConflictNote with={clash} owners={owners} /> : null}
          {lesson ? <Button kind="danger" icon="trash-2" label={t('capture.log.delete')} onClick={del} /> : null}
        </>
      ) : null}
    </Sheet>
  );
}
