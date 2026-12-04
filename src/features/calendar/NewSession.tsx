import { useState } from 'react';

import { useSettings } from '@/db/settings';
import { addDays, isoWeekday, nowTime } from '@/domain/dates';
import { type Owner, ownerCols } from '@/features/capture/data';
import { useT } from '@/i18n';
import { closeModal } from '@/nav';
import { Chip, DateField, IconButton, Segmented, Sheet } from '@/ui/kit';

import { scheduleOneOff, scheduleWeekly } from './actions';
import { ConflictNote, OwnerSelect, useDraftConflict, WeekdayPills, WhenFields, type WhenDraft } from './forms';
import styles from './forms.module.css';
import { hhmm, minutes } from './occurrences';

/** Schedule a one-off session or a weekly series (several weekdays at once). */
export function NewSession({ date, time, ownerId, owners }: { date: string; time?: string; ownerId?: string; owners: Owner[] }) {
  const t = useT();
  const { lessonMinutes } = useSettings();
  const [owner, setOwner] = useState<Owner | null>(() => owners.find((o) => o.id === ownerId) ?? null);
  const [when, setWhen] = useState<WhenDraft>({ date, time: time ?? hhmm(Math.ceil((minutes(nowTime()) + 1) / 60) * 60), duration: null });
  const [weekly, setWeekly] = useState(false);
  const [picked, setPicked] = useState<number[] | null>(null);
  const [ends, setEnds] = useState(false);
  const [endsOn, setEndsOn] = useState('');
  const [saving, setSaving] = useState(false);

  const startTime = when.time;
  const dur = when.duration ?? lessonMinutes;
  const weekdays = picked ?? [isoWeekday(when.date)];
  const endDate = endsOn < when.date ? when.date : endsOn; // moving the start past the end pushes the end along
  const until = ends ? endDate : null;
  const valid = !!owner && !!startTime && dur > 0 && (!weekly || weekdays.length > 0);
  const clash = useDraftConflict({ date: when.date, time: when.time, durationMin: dur, weekdays: weekly ? weekdays : undefined, endsOn: until });

  async function submit() {
    if (!valid || saving || !owner || !startTime) return;
    setSaving(true);
    if (weekly) await scheduleWeekly({ ...ownerCols(owner), weekdays, startTime, durationMin: dur }, when.date, until);
    else await scheduleOneOff(ownerCols(owner), { date: when.date, startTime, durationMin: dur });
    closeModal();
  }

  return (
    <Sheet stable title={t('calendar.new.title')} onClose={closeModal} primary={{ label: t('common.actions.save'), onPress: submit, disabled: !valid, loading: saving }}>
      <OwnerSelect owners={owners} value={owner} onChange={setOwner} />
      <WhenFields value={when} onChange={setWhen} />
      <Segmented<'once' | 'weekly'>
        aria-label={t('calendar.form.weekly')}
        value={weekly ? 'weekly' : 'once'}
        onChange={(v) => setWeekly(v === 'weekly')}
        options={[
          { value: 'once', label: t('calendar.form.once') },
          { value: 'weekly', label: t('calendar.form.weekly') },
        ]}
      />
      {weekly ? (
        <div className={styles.stack}>
          <WeekdayPills value={weekdays} onChange={setPicked} />
          {ends ? (
            <div className={styles.inline}>
              <DateField label={t('calendar.form.endsOn')} value={endDate} onChange={setEndsOn} min={when.date} />
              <IconButton
                icon="x"
                label={t('common.actions.close')}
                onClick={() => {
                  setEnds(false);
                  setEndsOn('');
                }}
              />
            </div>
          ) : (
            <div className={styles.chips}>
              <Chip
                icon="plus"
                label={t('calendar.form.endsOn')}
                onClick={() => {
                  setEnds(true);
                  setEndsOn(addDays(when.date, 84));
                }}
              />
            </div>
          )}
        </div>
      ) : null}
      <ConflictNote with={clash} owners={owners} />
    </Sheet>
  );
}
