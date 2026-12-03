import { useState } from 'react';
import { View } from 'react-native';

import { useSettings } from '@/db/settings';
import { isoWeekday, nowTime } from '@/domain/dates';
import { type Owner, ownerCols, useOwners } from '@/features/capture/data';
import { OwnerPicker } from '@/features/capture/OwnerPicker';
import { isValidDate, parseTime } from '@/features/capture/schedule';
import { closeSheet } from '@/features/capture/util';
import { useT } from '@/i18n';
import { Chip, Field, IconButton, Segmented, Sheet } from '@/ui/kit';
import { space } from '@/ui/theme';

import { scheduleOneOff, scheduleWeekly } from './actions';
import { ConflictNote, useDraftConflict, WeekdayChips, WhenFields, type WhenDraft } from './forms';
import { hhmm, minutes } from './occurrences';

/** Schedule a one-off session or a weekly series (several weekdays at once). */
export function NewSession({ date, time, ownerId }: { date: string; time?: string; ownerId?: string }) {
  const t = useT();
  const { lessonMinutes } = useSettings();
  const owners = useOwners() ?? [];
  const [owner, setOwner] = useState<Owner | null>(() => owners.find((o) => o.id === ownerId) ?? null);
  const [when, setWhen] = useState<WhenDraft>({ date, time: time ?? hhmm(Math.ceil((minutes(nowTime()) + 1) / 60) * 60), duration: null });
  const [weekly, setWeekly] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [ends, setEnds] = useState(false);
  const [endsOn, setEndsOn] = useState('');
  const [saving, setSaving] = useState(false);

  const startTime = parseTime(when.time);
  const dur = when.duration ?? lessonMinutes;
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
    <Sheet stable title={t('calendar.new.title')} onClose={closeSheet} primary={{ label: t('common.actions.save'), onPress: submit, disabled: !valid, loading: saving }}>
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
          <WeekdayChips value={weekdays} onChange={setPicked} />
          {ends ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.sm }}>
              <View style={{ flex: 1, maxWidth: 200 }}>
                <Field accessibilityLabel={t('calendar.form.endsOn')} value={endsOn} onChangeText={setEndsOn} placeholder="YYYY-MM-DD" autoFocus error={endOk || !endsOn ? undefined : t('calendar.form.endError')} />
              </View>
              <IconButton icon="x" label={t('common.actions.close')} onPress={() => { setEnds(false); setEndsOn(''); }} style={{ marginTop: 2 }} />
            </View>
          ) : (
            <View style={{ alignSelf: 'flex-start' }}>
              <Chip icon="plus" label={t('calendar.form.endsOn')} onPress={() => setEnds(true)} />
            </View>
          )}
        </View>
      ) : null}
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}

