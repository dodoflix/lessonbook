import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import { AvatarCreator, avatarFromSeed, parseAvatar, randomAvatar, serializeAvatar } from '@/features/avatar';
import { LANGUAGES, chooseLanguage, useLanguage, useT } from '@/i18n';
import { connectGoogle, syncNow, useSyncStatus } from '@/sync';
import { CurrencySelect } from '@/ui/currency';
import { Avatar, Button, Chip, Field, Icon, type IconName, Select, Text } from '@/ui/kit';
import { Pop, PressableScale } from '@/ui/motion';
import { type SectionKey, radius, space, useTheme } from '@/ui/theme';

import { Confetti } from './Confetti';
import { addStudent, type Draft, localCounts, PAYDAYS, removeStudent } from './data';
import { isRestored, syncSettled } from './decide';
import { ChoiceCard, Crew, Heading, Hero } from './parts';

type SetDraft = (patch: Partial<Draft>) => void;

const LESSON_MINUTES = [30, 40, 45, 50, 60];

export function WelcomeStep() {
  const t = useT();
  const { c } = useTheme();
  const lang = useLanguage();
  return (
    <View style={{ gap: space.xl }}>
      <Crew />
      <Heading title={t('onboarding.welcome.title')} subtitle={t('onboarding.welcome.subtitle')} />
      <View accessibilityRole="radiogroup" accessibilityLabel={t('onboarding.welcome.language')} style={{ flexDirection: 'row', gap: space.md }}>
        {LANGUAGES.map((l) => {
          const on = l.code === lang;
          return (
            <PressableScale
              key={l.code}
              accessibilityRole="radio"
              accessibilityState={{ selected: on }}
              accessibilityLabel={l.name}
              onPress={() => chooseLanguage(l.code)}
              scaleTo={0.96}
              style={{
                flex: 1,
                minHeight: 84,
                borderRadius: radius.lg,
                borderWidth: 2,
                borderColor: on ? c.accent : 'transparent',
                backgroundColor: on ? c.accentSoft : c.surfaceAlt,
                alignItems: 'center',
                justifyContent: 'center',
              }}>
              <Text variant="title" color={on ? c.accent : c.text}>{l.code.toUpperCase()}</Text>
              <Text variant="label" color={on ? c.accent : c.muted}>{l.name}</Text>
            </PressableScale>
          );
        })}
      </View>
    </View>
  );
}

export function YouStep({ draft, set, next }: { draft: Draft; set: SetDraft; next: () => void }) {
  const t = useT();
  const saved = useSettings();
  const [customizing, setCustomizing] = useState(false);
  const name = draft.name ?? saved.teacherName;
  const avatar = draft.avatar ?? saved.teacherAvatar;
  const spec = parseAvatar(avatar) ?? avatarFromSeed('teacher');
  const shuffle = () => set({ avatar: serializeAvatar(randomAvatar()) });
  return (
    <View style={{ gap: space.xl }}>
      <Heading title={t('onboarding.profile.title')} />
      {customizing ? (
        <View style={{ gap: space.md, alignItems: 'center' }}>
          <Button icon="check" kind="primary" label={t('onboarding.profile.done')} onPress={() => setCustomizing(false)} />
          <View style={{ alignSelf: 'stretch' }}>
            <AvatarCreator value={spec} onChange={(s) => set({ avatar: serializeAvatar(s) })} />
          </View>
        </View>
      ) : (
        <View style={{ gap: space.md, alignItems: 'center' }}>
          <PressableScale accessibilityRole="button" accessibilityLabel={t('onboarding.profile.randomize')} onPress={shuffle} scaleTo={0.94}>
            <Avatar name={name} seed="teacher" avatar={avatar} size={132} />
          </PressableScale>
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
            <Button icon="shuffle" label={t('onboarding.profile.randomize')} onPress={shuffle} />
            <Button icon="sliders" label={t('onboarding.profile.customize')} onPress={() => setCustomizing(true)} />
          </View>
        </View>
      )}
      <Field
        placeholder={t('onboarding.profile.namePlaceholder')}
        accessibilityLabel={t('onboarding.profile.name')}
        value={name}
        onChangeText={(v) => set({ name: v })}
        autoFocus
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={next}
      />
    </View>
  );
}

export function BillingStep({ draft, set, next }: { draft: Draft; set: SetDraft; next: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const saved = useSettings();
  const unit = draft.unit ?? saved.billingUnit;
  const currency = draft.currency ?? saved.currency;
  const rate = draft.rate ?? (saved.defaultRateCents ? String(saved.defaultRateCents / 100) : '');
  const minutes = draft.lessonMin ?? saved.lessonMinutes;
  const [custom, setCustom] = useState(!LESSON_MINUTES.includes(minutes));
  return (
    <View style={{ gap: space.xl }}>
      <Heading title={t('onboarding.billing.title')} />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.md }}>
        <ChoiceCard icon="clock" tint="today" title={t('onboarding.billing.hour')} hint={t('onboarding.billing.hourHint')} selected={unit === 'hour'} onPress={() => set({ unit: 'hour' })} />
        <ChoiceCard icon="tag" tint="students" title={t('onboarding.billing.lesson')} hint={t('onboarding.billing.lessonHint')} selected={unit === 'lesson'} onPress={() => set({ unit: 'lesson' })} />
      </View>
      {unit === 'lesson' ? (
        <View style={{ gap: space.sm }}>
          <Text variant="label" color={c.muted}>{t('onboarding.billing.length')}</Text>
          <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
            {LESSON_MINUTES.map((m) => (
              <Chip key={m} label={t('onboarding.billing.minutes', { m })} selected={!custom && minutes === m} onPress={() => { setCustom(false); set({ lessonMin: m }); }} />
            ))}
            <Chip label={t('onboarding.billing.otherLength')} selected={custom} onPress={() => setCustom(true)} />
          </View>
          {custom ? (
            <Field
              accessibilityLabel={t('onboarding.billing.customMinutes')}
              placeholder={t('onboarding.billing.customMinutes')}
              value={minutes ? String(minutes) : ''}
              onChangeText={(v) => set({ lessonMin: Number.parseInt(v.replace(/\D/g, ''), 10) || 0 })}
              inputMode="numeric"
              maxLength={3}
            />
          ) : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', gap: space.md, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            label={unit === 'lesson' ? t('onboarding.billing.lessonPrice') : t('onboarding.billing.hourRate')}
            value={rate}
            onChangeText={(v) => set({ rate: v })}
            inputMode="decimal"
            placeholder="0"
            returnKeyType="done"
            onSubmitEditing={next}
          />
        </View>
        <View style={{ width: 176 }}>
          <CurrencySelect value={currency} onChange={(code) => set({ currency: code })} />
        </View>
      </View>
    </View>
  );
}

export function PayStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const t = useT();
  const saved = useSettings();
  const mode = draft.payMode ?? saved.payMode;
  const day = draft.payday ?? saved.paydayDay;
  return (
    <View style={{ gap: space.xl }}>
      <Heading title={t('onboarding.pay.title')} />
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.md }}>
        <ChoiceCard icon="users" tint="students" title={t('onboarding.pay.each')} hint={t('onboarding.pay.eachHint')} selected={mode === 'per_account'} onPress={() => set({ payMode: 'per_account' })} />
        <ChoiceCard icon="calendar" tint="money" title={t('onboarding.pay.monthly')} hint={t('onboarding.pay.monthlyHint')} selected={mode === 'payday'} onPress={() => set({ payMode: 'payday' })} />
      </View>
      {mode === 'payday' ? (
        <Select
          label={t('onboarding.pay.payday')}
          value={String(day)}
          onChange={(v) => set({ payday: Number(v) })}
          options={PAYDAYS.map((d) => ({ value: String(d), label: d === 31 ? t('onboarding.pay.lastDay') : t('onboarding.pay.dayOfMonth', { day: d }) }))}
        />
      ) : null}
    </View>
  );
}

interface StudentRow { id: string; name: string; avatar: string | null }

export function StudentsStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const t = useT();
  const { c } = useTheme();
  const rows = useQuery<StudentRow>('SELECT id, name, avatar FROM students WHERE deleted = 0 AND archived = 0 ORDER BY created_at, rowid') ?? [];
  const text = draft.pending ?? '';
  const add = () => {
    const name = text;
    set({ pending: '' });
    void addStudent(name);
  };
  return (
    <View style={{ gap: space.lg }}>
      <Heading title={t('onboarding.students.title')} subtitle={t('onboarding.students.hint')} />
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Field
            placeholder={t('onboarding.students.placeholder')}
            accessibilityLabel={t('onboarding.students.placeholder')}
            value={text}
            onChangeText={(v) => set({ pending: v })}
            autoFocus
            autoCapitalize="words"
            returnKeyType="done"
            submitBehavior="submit"
            onSubmitEditing={add}
          />
        </View>
        <Button kind="primary" icon="plus" label={t('onboarding.students.add')} onPress={add} disabled={!text.trim()} style={{ minHeight: 52 }} />
      </View>
      {rows.length ? (
        <View style={{ gap: space.sm }}>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }} accessibilityLiveRegion="polite">
            {rows.map((s) => (
              <Pop key={s.id}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingLeft: space.xs, paddingRight: space.xs, height: 40, borderRadius: radius.pill, backgroundColor: c.surfaceAlt }}>
                  <Avatar name={s.name} seed={s.id} avatar={s.avatar} size={30} />
                  <Text variant="label" numberOfLines={1} style={{ maxWidth: 140 }}>{s.name}</Text>
                  <Pressable accessibilityRole="button" accessibilityLabel={t('onboarding.students.remove', { name: s.name })} hitSlop={8} onPress={() => void removeStudent(s.id)} style={{ width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
                    <Icon name="x" size={16} color={c.muted} />
                  </Pressable>
                </View>
              </Pop>
            ))}
          </View>
          <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>{t('onboarding.students.count', { count: rows.length })}</Text>
        </View>
      ) : null}
    </View>
  );
}

function Option({ icon, tint, title, body, onPress, busy, primary }: { icon: IconName; tint: SectionKey; title: string; body: string; onPress: () => void; busy?: boolean; primary?: boolean }) {
  const { c, sections } = useTheme();
  const h = sections[tint];
  return (
    <PressableScale
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${body}`}
      disabled={busy}
      onPress={onPress}
      scaleTo={0.98}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: space.lg,
        padding: space.lg,
        minHeight: 92,
        borderRadius: radius.lg,
        borderWidth: 2,
        borderColor: primary ? h.solid : 'transparent',
        backgroundColor: primary ? h.bg : c.surfaceAlt,
      }}>
      <View style={{ width: 56, height: 56, borderRadius: 20, backgroundColor: primary ? h.solid : c.surface, alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator color={h.ink} /> : <Icon name={icon} size={28} color={primary ? h.ink : h.fg} />}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" color={c.muted}>{body}</Text>
      </View>
    </PressableScale>
  );
}

/**
 * Sync choice. Runs BEFORE any setup so nothing synced has been written yet: after a Google sign-in
 * and the first sync round, rows that exist locally can only have been restored from Drive, and then
 * setup is skipped (`onRestored`). Otherwise the teacher continues with `next`.
 */
export function SyncStep({ next, onRestored }: { next: () => void; onRestored: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const status = useSyncStatus();
  const [phase, setPhase] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [fresh, setFresh] = useState(false);
  const settled = syncSettled(status);
  useEffect(() => {
    if (!settled) {
      setFresh(false);
      return;
    }
    let cancelled = false;
    void localCounts().then((n) => {
      if (cancelled) return;
      if (isRestored(n)) onRestored();
      else setFresh(true);
    });
    return () => {
      cancelled = true;
    };
    // Re-check after a retry completes (lastSyncedAt changes); onRestored is stable enough per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, status.lastSyncedAt, status.state]);

  const connect = async () => {
    setPhase('busy');
    const ok = await connectGoogle().catch(() => false);
    setPhase(ok ? 'idle' : 'failed');
  };

  return (
    <View style={{ gap: space.xl }}>
      <Hero icon="cloud" tint="settings" />
      <Heading title={t('onboarding.sync.title')} />
      <View style={{ gap: space.md }}>
        {status.connected ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.successSoft }}>
              {settled ? <Icon name="check-circle" size={26} color={c.success} /> : <ActivityIndicator color={c.success} />}
              <Text variant="bodyStrong" color={c.success} style={{ flex: 1 }}>
                {!settled ? t('onboarding.sync.syncing') : status.account ? t('onboarding.sync.connected', { account: status.account }) : t('onboarding.sync.connectedNoAccount')}
              </Text>
            </View>
            {settled && status.error ? (
              <View accessibilityLiveRegion="polite" style={{ gap: space.sm, padding: space.md, borderRadius: radius.md, backgroundColor: c.dangerSoft }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md }}>
                  <Icon name="alert-circle" size={20} color={c.danger} />
                  <Text variant="small" color={c.danger} style={{ flex: 1 }}>{status.error}</Text>
                </View>
                <Button label={t('common.actions.retry')} icon="refresh-cw" onPress={() => void syncNow()} />
              </View>
            ) : null}
            {fresh ? <Button kind="primary" size="lg" label={t('onboarding.next')} onPress={next} /> : null}
          </>
        ) : (
          <>
            <Option primary icon="cloud" tint="settings" title={phase === 'busy' ? t('onboarding.sync.connecting') : t('onboarding.sync.googleTitle')} body={t('onboarding.sync.googleBody')} busy={phase === 'busy'} onPress={connect} />
            {phase === 'failed' ? (
              <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: c.dangerSoft }}>
                <Icon name="alert-circle" size={20} color={c.danger} />
                <Text variant="small" color={c.danger} style={{ flex: 1 }}>{status.error ?? t('onboarding.sync.failed')}</Text>
              </View>
            ) : null}
            <Option icon="smartphone" tint="money" title={phase === 'failed' ? t('onboarding.sync.continueOffline') : t('onboarding.sync.localTitle')} body={t('onboarding.sync.localBody')} onPress={next} />
          </>
        )}
        <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>{t('onboarding.sync.changeAnytime')}</Text>
      </View>
    </View>
  );
}

export function FinishStep({ restored }: { restored: boolean }) {
  const t = useT();
  const saved = useSettings();
  const shown = saved.teacherName.trim();
  const title = restored ? t('onboarding.finish.backTitle') : shown ? t('onboarding.finish.titleNamed', { name: shown }) : t('onboarding.finish.title');
  return (
    <View style={{ gap: space.xl, alignItems: 'center', paddingTop: space.xl }}>
      <View style={{ alignItems: 'center', justifyContent: 'center', width: 180, height: 180 }}>
        <Confetti />
        <Pop delay={120}>
          <Avatar name={shown} seed="teacher" avatar={saved.teacherAvatar} size={132} />
        </Pop>
      </View>
      <Heading title={title} subtitle={restored ? t('onboarding.finish.backSubtitle') : t('onboarding.finish.subtitle')} />
    </View>
  );
}
