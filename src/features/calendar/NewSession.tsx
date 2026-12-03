import { useState } from 'react';
import { View } from 'react-native';

import { useSettings } from '@/db/settings';
import { isoWeekday, nowTime } from '@/domain/dates';
import { type Owner, ownerCols, useOwners } from '@/features/capture/data';
import { OwnerPicker } from '@/features/capture/OwnerPicker';
import { isValidDate, parseTime } from '@/features/capture/schedule';
import { closeSheet } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Chip, Field, Segmented, Sheet, Text } from '@/ui/kit';
import { space, useTheme } from '@/ui/theme';

import { scheduleOneOff, scheduleWeekly } from './actions';
import { ConflictNote, useDraftConflict, WeekdayChips, WhenFields, type WhenDraft } from './forms';
import { hhmm, minutes } from './occurrences';

/** Schedule a one-off session or a weekly series (several weekdays at once). */
export function NewSession({ date, time, ownerId }: { date: string; time?: string; ownerId?: string }) {
  const t = useT();
  const { c } = useTheme();
  const { defaultDurationMin } = useSettings();
  const owners = useOwners() ?? [];
  const [owner, setOwner] = useState<Owner | null>(() => owners.find((o) => o.id === ownerId) ?? null);
  const [when, setWhen] = useState<WhenDraft>({ date, time: time ?? hhmm(Math.ceil((minutes(nowTime()) + 1) / 60) * 60), duration: null });
  const [weekly, setWeekly] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [ends, setEnds] = useState(false);
  const [endsOn, setEndsOn] = useState('');
  const [saving, setSaving] = useState(false);

  const startTime = parseTime(when.time);
  const dur = when.duration ?? defaultDurationMin;
  const weekdays = picked ?? (isValidDate(when.date) ? [isoWeekday(when.date)] : []);
  const until = ends ? endsOn : null;
  const endOk = !ends || (isValidDate(endsOn) && endsOn >= when.date);
  const valid = !!owner && isValidDate(when.date) && !!startTime && dur > 0 && (!weekly || (weekdays.length > 0 && endOk));
  const clash = useDraftConflict({ date: when.date, time: when.time, durationMin: dur, weekdays: weekly ? weekdays : undefined, endsOn: until });

  async function submit() {
    if (!valid || saving || !owner || !startTime) return;
    setSaving(true);
    if (weekly) await scheduleWeekly({ ...ownerCols(owner), weekdays, startTime, durationMin: dur }, when.date, until);
    else await scheduleOneOff(ownerCols(owner), { date: when.date, startTime, durationMin: dur });
    closeSheet();
  }

  return (
    <Sheet title={t('calendar.new.title')} onClose={closeSheet} primary={{ label: t('common.actions.save'), onPress: submit, disabled: !valid, loading: saving }}>
      <OwnerPicker owners={owners} value={owner} onChange={setOwner} />
      <WhenFields value={when} onChange={setWhen} />
      <Segmented<'once' | 'weekly'>
        value={weekly ? 'weekly' : 'once'}
        onChange={(v) => setWeekly(v === 'weekly')}
        options={[
          { value: 'once', label: t('calendar.form.once') },
          { value: 'weekly', label: t('calendar.form.weekly') },
        ]}
      />
      {weekly ? (
        <View style={{ gap: space.md }}>
          <Text variant="label" color={c.muted}>
            {t('calendar.form.repeatOn')}
          </Text>
          <WeekdayChips value={weekdays} onChange={setPicked} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
            <Chip label={t('calendar.form.endsNever')} selected={!ends} onPress={() => setEnds(false)} />
            <Chip label={t('calendar.form.endsOn')} icon="calendar" selected={ends} onPress={() => setEnds(true)} />
          </View>
          {ends ? <Field label={t('calendar.form.endDate')} value={endsOn} onChangeText={setEndsOn} placeholder="YYYY-MM-DD" error={endOk ? undefined : t('calendar.form.endError')} style={{ maxWidth: 200 }} /> : null}
        </View>
      ) : null}
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}

