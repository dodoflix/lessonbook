import { useState } from 'react';
import { View } from 'react-native';

import { remove, save, useQuery } from '@/db/db';
import type { Slot } from '@/db/schema';
import { useSettings } from '@/db/settings';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { type Owner, ownerCols, ownerId, useOwners } from '@/features/capture/data';
import { OwnerPicker } from '@/features/capture/OwnerPicker';
import { parseTime } from '@/features/capture/schedule';
import { closeSheet, confirmDestructive } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Avatar, Button, Card, Chip, Divider, Field, ListRow, Section, Sheet, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

const DAYS = [1, 2, 3, 4, 5, 6, 7];

interface Form {
  slot?: Slot;
  weekdays: number[];
  time: string;
  duration: number | null;
  owner: Owner | null;
}

/**
 * Weekly recurring slots. Deleting is a plain soft delete: slots are only ever read to build
 * today's schedule, and lessons already logged are stored independently, so no history is lost.
 */
export default function Timetable() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const settings = useSettings();
  const owners = useOwners();
  const slots = useQuery<Slot>('SELECT * FROM slots WHERE deleted = 0 AND (ends_on IS NULL OR ends_on >= ?) ORDER BY start_time', [today()]);
  const [form, setForm] = useState<Form | null>(null);
  if (!owners || !slots) return null;

  const patch = (x: Partial<Form>) => setForm((s) => s && { ...s, ...x });
  const active = new Map(owners.filter((o) => !o.archived).map((o) => [o.id, o]));
  const dur = form ? (form.duration ?? settings.defaultDurationMin) : 0;
  const time = form ? parseTime(form.time) : null;
  const valid = !!form && !!time && !!form.owner && form.weekdays.length > 0 && dur > 0;

  const open = (slot?: Slot) =>
    setForm({
      slot,
      weekdays: slot ? [slot.weekday] : [],
      time: slot?.start_time ?? '',
      duration: slot?.duration_min ?? null,
      owner: slot ? (owners.find((o) => o.id === ownerId(slot)) ?? null) : null,
    });

  async function submit() {
    if (!form || !valid || !form.owner || !time) return;
    for (const weekday of form.weekdays) {
      await save('slots', {
        id: form.slot?.id,
        weekday,
        start_time: time,
        duration_min: dur,
        ...ownerCols(form.owner),
        starts_on: form.slot?.starts_on ?? today(),
      });
    }
    setForm(null);
  }

  async function del(slot: Slot) {
    if (await confirmDestructive(t('capture.timetable.deleteTitle'), t('capture.timetable.deleteBody'), t('common.actions.delete'), t('common.actions.cancel'))) {
      await remove('slots', slot.id);
      setForm(null);
    }
  }

  if (form) {
    return (
      <Sheet
        title={t(form.slot ? 'capture.timetable.titleEdit' : 'capture.timetable.titleNew')}
        onClose={() => setForm(null)}
        primary={{ label: t('common.actions.save'), onPress: submit, disabled: !valid }}>
        <OwnerPicker owners={owners} value={form.owner} onChange={(owner) => patch({ owner })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {DAYS.map((w) => (
            <Chip
              key={w}
              label={f.weekday(w, 'short')}
              selected={form.weekdays.includes(w)}
              onPress={() => patch({ weekdays: form.slot ? [w] : form.weekdays.includes(w) ? form.weekdays.filter((x) => x !== w) : [...form.weekdays, w] })}
            />
          ))}
        </View>
        <Field
          label={t('capture.timetable.start')}
          value={form.time}
          onChangeText={(v) => patch({ time: v })}
          onBlur={() => time && patch({ time })}
          placeholder={t('capture.log.timePlaceholder')}
          keyboardType="numbers-and-punctuation"
          error={!form.time.trim() || time ? undefined : t('capture.log.timeError')}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          {settings.durations.map((m) => (
            <Chip key={m} label={f.duration(m)} selected={dur === m} onPress={() => patch({ duration: m })} />
          ))}
        </View>
        {form.slot ? <Button kind="danger" icon="trash-2" label={t('capture.timetable.delete')} onPress={() => del(form.slot!)} /> : null}
      </Sheet>
    );
  }

  const shown = slots.filter((s) => active.has(ownerId(s)));
  return (
    <Sheet title={t('capture.timetable.title')} onClose={closeSheet}>
      {shown.length === 0 ? <Text color={c.muted}>{t('capture.timetable.empty')}</Text> : null}
      <Button kind={shown.length ? 'secondary' : 'primary'} icon="plus" label={t('capture.timetable.add')} onPress={() => open()} />
      {DAYS.map((w) => {
        const day = shown.filter((s) => s.weekday === w);
        return day.length ? (
          <Section key={w} title={f.weekday(w)} style={{ marginTop: 0 }}>
            <Card padded={false}>
              {day.map((s, i) => {
                const o = active.get(ownerId(s))!;
                return (
                  <View key={s.id}>
                    {i ? <Divider /> : null}
                    <ListRow
                      title={o.name}
                      subtitle={`${f.time(s.start_time)} · ${f.duration(s.duration_min)}`}
                      leading={<Avatar name={o.name} color={o.color} group={o.kind === 'group'} />}
                      onPress={() => open(s)}
                      chevron
                    />
                  </View>
                );
              })}
            </Card>
          </Section>
        ) : null;
      })}
    </Sheet>
  );
}
