import { type KeyboardEvent, useEffect, useState } from 'react';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import { AvatarCreator, avatarFromSeed, parseAvatar, randomAvatar, serializeAvatar } from '@/features/avatar';
import { typedAmount } from '@/features/money/amount';
import { PaydayField } from '@/features/money/PaydayField';
import { useEarningsLock } from '@/features/privacy/lock';
import { askPin } from '@/features/privacy/PinSheet';
import { usePermission } from '@/features/reminders/permission';
import { loadPrefs, usePrefs } from '@/features/reminders/prefs';
import { askPermission, updatePrefs } from '@/features/reminders/scheduler';
import { BEFORE_OPTIONS } from '@/features/reminders/types';
import { chooseLanguage, LANGUAGES, useLanguage, useT } from '@/i18n';
import { useFormat } from '@/domain/format';
import { install, useInstallKind } from '@/pwa/install';
import { connectGoogle, syncNow, useSyncStatus } from '@/sync';
import { CurrencySelect } from '@/ui/currency';
import { Avatar, Button, Card, ChipGrid, Chip, ChoiceTile, Confetti, Crew, Field, Fill, Grid, Icon, IconTile, Notice, OptionCard, PersonPill, play, Portrait, Row, Segmented, Spinner, Stack, StepHero, StepPage, Text, Toggle, useLayout } from '@/ui/kit';

import { addStudent, type Draft, localCounts, removeStudent } from './data';
import { isRestored, syncSettled } from './decide';

type SetDraft = (patch: Partial<Draft>) => void;

const LESSON_MINUTES = [30, 40, 45, 50, 60];

/** Enter in a text field continues (IME composition excluded). */
const onEnter = (go: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
    e.preventDefault();
    go();
  }
};

export function WelcomeStep() {
  const t = useT();
  const lang = useLanguage();
  return (
    <StepPage art={<Crew />} still title={t('onboarding.welcome.title')} hint={t('onboarding.welcome.subtitle')}>
      <Grid columns={2} role="radiogroup" aria-label={t('onboarding.welcome.language')}>
        {LANGUAGES.map((l) => (
          <ChoiceTile compact key={l.code} name="language" value={l.code} checked={l.code === lang} onSelect={() => void chooseLanguage(l.code)} title={l.code.toUpperCase()} hint={l.name} />
        ))}
      </Grid>
    </StepPage>
  );
}

/** The character editor as its own full-frame screen (the frame lays it over the card, so opening it moves nothing underneath). */
export function CustomizeStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const saved = useSettings();
  const spec = parseAvatar(draft.avatar ?? saved.teacherAvatar) ?? avatarFromSeed('teacher');
  return <AvatarCreator value={spec} onChange={(s) => set({ avatar: serializeAvatar(s) })} />;
}

export function YouStep({ draft, set, next, setCustomizing }: { draft: Draft; set: SetDraft; next: () => void; setCustomizing: (on: boolean) => void }) {
  const t = useT();
  const saved = useSettings();
  const { wide, split } = useLayout();
  const name = draft.name ?? saved.teacherName;
  const avatar = draft.avatar ?? saved.teacherAvatar;
  const shuffle = () => set({ avatar: serializeAvatar(randomAvatar()) });
  const who = (
    // The nudge replays per keystroke, so the character reacts while the name is typed (not on first paint).
    <Portrait
      nudge={draft.name === undefined ? undefined : name.length}
      label={t('onboarding.profile.randomize')}
      onClick={shuffle}
      actions={
        <>
          <Button icon="shuffle" label={t('onboarding.profile.randomize')} onClick={shuffle} />
          <Button icon="sliders" label={t('onboarding.profile.customize')} onClick={() => setCustomizing(true)} />
        </>
      }>
      <Avatar name={name} seed="teacher" avatar={avatar} size={wide && split ? 176 : 124} />
    </Portrait>
  );
  return (
    <StepPage art={who} keepArt title={t('onboarding.profile.title')} hint={t('onboarding.profile.hint')}>
      <Field
        aria-label={t('onboarding.profile.name')}
        placeholder={t('onboarding.profile.namePlaceholder')}
        value={name}
        onChangeText={(v) => set({ name: v })}
        autoFocus
        autoCapitalize="words"
        autoComplete="name"
        enterKeyHint="next"
        onKeyDown={onEnter(next)}
      />
    </StepPage>
  );
}

export function BillingStep({ draft, set, next }: { draft: Draft; set: SetDraft; next: () => void }) {
  const t = useT();
  const saved = useSettings();
  const unit = draft.unit ?? saved.billingUnit;
  const currency = draft.currency ?? saved.currency;
  const rate = draft.rate ?? (saved.defaultRateCents ? typedAmount(saved.defaultRateCents) : '');
  const minutes = draft.lessonMin ?? saved.lessonMinutes;
  const [custom, setCustom] = useState(!LESSON_MINUTES.includes(minutes));
  return (
    <StepPage art={<StepHero icon="credit-card" tone={1} />} title={t('onboarding.billing.title')} hint={t('onboarding.billing.hint')}>
      <Grid columns={2} role="radiogroup" aria-label={t('onboarding.billing.title')}>
        <ChoiceTile name="unit" value="hour" icon="clock" tone={1} title={t('onboarding.billing.hour')} hint={t('onboarding.billing.hourHint')} checked={unit === 'hour'} onSelect={() => set({ unit: 'hour' })} />
        <ChoiceTile name="unit" value="lesson" icon="tag" tone={4} title={t('onboarding.billing.lesson')} hint={t('onboarding.billing.lessonHint')} checked={unit === 'lesson'} onSelect={() => set({ unit: 'lesson' })} />
      </Grid>
      <Row gap="md" align="start">
        <Fill>
          <Field
            label={unit === 'lesson' ? t('onboarding.billing.lessonPrice') : t('onboarding.billing.hourRate')}
            value={rate}
            onChangeText={(v) => set({ rate: v })}
            inputMode="decimal"
            placeholder="0"
            enterKeyHint="done"
            onKeyDown={onEnter(next)}
          />
        </Fill>
        <Stack grow maxWidth="field">
          <CurrencySelect value={currency} onChange={(code) => set({ currency: code })} />
        </Stack>
      </Row>
      {/* Below the rate row: revealing it moves nothing that is already on screen. */}
      {unit === 'lesson' ? (
        <Stack gap="sm">
          <Text variant="label" tone="muted">
            {t('onboarding.billing.length')}
          </Text>
          <ChipGrid columns={3}>
            {LESSON_MINUTES.map((m) => (
              <Chip
                key={m}
                label={t('onboarding.billing.minutes', { m })}
                selected={!custom && minutes === m}
                onClick={() => {
                  setCustom(false);
                  set({ lessonMin: m });
                }}
              />
            ))}
            <Chip label={t('onboarding.billing.otherLength')} selected={custom} onClick={() => setCustom(true)} />
          </ChipGrid>
          {custom ? (
            <Field
              aria-label={t('onboarding.billing.customMinutes')}
              placeholder={t('onboarding.billing.customMinutes')}
              value={minutes ? String(minutes) : ''}
              onChangeText={(v) => set({ lessonMin: Number.parseInt(v.replace(/\D/g, ''), 10) || 0 })}
              inputMode="numeric"
              maxLength={3}
            />
          ) : null}
        </Stack>
      ) : null}
    </StepPage>
  );
}

export function PayStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const t = useT();
  const saved = useSettings();
  const mode = draft.payMode ?? saved.payMode;
  const day = draft.payday ?? saved.paydayDay;
  return (
    <StepPage art={<StepHero icon="calendar" tone={2} />} title={t('onboarding.pay.title')} hint={t('onboarding.pay.hint')}>
      <Grid columns={2} role="radiogroup" aria-label={t('onboarding.pay.title')}>
        <ChoiceTile name="pay" value="per_account" icon="users" tone={2} title={t('onboarding.pay.each')} hint={t('onboarding.pay.eachHint')} checked={mode === 'per_account'} onSelect={() => set({ payMode: 'per_account' })} />
        <ChoiceTile name="pay" value="payday" icon="calendar" tone={5} title={t('onboarding.pay.monthly')} hint={t('onboarding.pay.monthlyHint')} checked={mode === 'payday'} onSelect={() => set({ payMode: 'payday' })} />
      </Grid>
      {mode === 'payday' ? <PaydayField label={t('onboarding.pay.payday')} lastLabel={t('onboarding.pay.lastDay')} value={day} onChange={(d) => set({ payday: d })} /> : null}
    </StepPage>
  );
}

/** Optional PIN that hides earnings. Choosing it opens the usual PIN sheet; cancelling it leaves the answer at "no". */
export function PrivacyStep() {
  const t = useT();
  const { enabled } = useEarningsLock();
  return (
    <StepPage art={<StepHero icon="lock" tone={6} />} title={t('onboarding.privacy.title')} hint={t('onboarding.privacy.hint')}>
      <Grid columns={2} role="radiogroup" aria-label={t('onboarding.privacy.title')}>
        <ChoiceTile name="privacy" value="off" icon="eye" tone={3} title={t('onboarding.privacy.off')} hint={t('onboarding.privacy.offHint')} checked={!enabled} onSelect={() => void askPin('disable')} />
        <ChoiceTile name="privacy" value="pin" icon="lock" tone={6} title={t('onboarding.privacy.on')} hint={t('onboarding.privacy.onHint')} checked={enabled} onSelect={() => void askPin('setup')} />
      </Grid>
      {enabled ? (
        <Text variant="small" tone="muted" center role="status">
          {t('onboarding.privacy.done')}
        </Text>
      ) : null}
    </StepPage>
  );
}

/** Reminder lead time and the check-in toggle (device-local prefs). Permission is only ever asked from a tap here, and only while a reminder is on. */
export function RemindersStep() {
  const t = useT();
  const f = useFormat();
  const prefs = usePrefs();
  const permission = usePermission();
  useEffect(() => void loadPrefs(), []); // the saved choice, when the page was reloaded mid-setup
  const blocked = permission.status === 'denied';
  const canAsk = permission.status === 'undetermined' || (blocked && permission.canAskAgain);
  const note = permission.status === 'unsupported' ? t('reminders.settings.unsupported') : blocked && !canAsk ? t('reminders.settings.deniedWeb') : null;
  return (
    <StepPage art={<StepHero icon="bell" tone={5} />} title={t('onboarding.reminders.title')} hint={t('onboarding.reminders.hint')}>
      <Stack gap="sm">
        <Text variant="label" tone="muted">
          {t('reminders.settings.before')}
        </Text>
        <Segmented<string>
          aria-label={t('reminders.settings.before')}
          value={String(prefs.before)}
          options={BEFORE_OPTIONS.map((m) => ({ value: String(m), label: m ? f.duration(m) : t('reminders.settings.off') }))}
          onChange={(v) => void updatePrefs({ before: BEFORE_OPTIONS.find((m) => String(m) === v)! })}
        />
      </Stack>
      <Toggle label={t('reminders.settings.checkIn')} value={prefs.checkIn} onChange={(checkIn) => void updatePrefs({ checkIn })} />
      {canAsk ? <Button icon="bell" label={t('reminders.settings.allow')} onClick={() => void askPermission()} /> : null}
      {note ? (
        <Text variant="small" tone="muted" role="status">
          {note}
        </Text>
      ) : null}
    </StepPage>
  );
}

interface StudentRow {
  id: string;
  name: string;
  avatar: string | null;
}

export function StudentsStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const t = useT();
  const rows = useQuery<StudentRow>('SELECT id, name, avatar FROM students WHERE deleted = 0 AND archived = 0 ORDER BY created_at, rowid') ?? [];
  const text = draft.pending ?? '';
  const add = () => {
    set({ pending: '' });
    void addStudent(text);
  };
  return (
    <StepPage art={<StepHero icon="users" tone={7} />} title={t('onboarding.students.title')} hint={t('onboarding.students.hint')}>
      <Row
        as="form"
        align="stretch"
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}>
        <Fill>
          <Field
            aria-label={t('onboarding.students.placeholder')}
            placeholder={t('onboarding.students.placeholder')}
            value={text}
            onChangeText={(v) => set({ pending: v })}
            autoFocus
            autoCapitalize="words"
            enterKeyHint="done"
          />
        </Fill>
        <Button type="submit" kind="primary" icon="plus" label={t('onboarding.students.add')} disabled={!text.trim()} />
      </Row>
      {rows.length ? (
        <Stack gap="sm">
          <Row as="ul" wrap justify="center" aria-live="polite">
            {rows.map((s) => (
              <PersonPill key={s.id} avatar={<Avatar name={s.name} seed={s.id} avatar={s.avatar} size={30} />} name={s.name} removeLabel={t('onboarding.students.remove', { name: s.name })} onRemove={() => void removeStudent(s.id)} />
            ))}
          </Row>
          <Text variant="small" tone="muted" center>
            {t('onboarding.students.count', { count: rows.length })}
          </Text>
        </Stack>
      ) : null}
    </StepPage>
  );
}

/**
 * Sync choice. Runs BEFORE any setup so nothing synced has been written yet: after a Google sign-in
 * and the first sync round, rows that exist locally can only have been restored from Drive, and then
 * setup is skipped (`onRestored`). Otherwise the teacher continues with `next`.
 */
export function SyncStep({ next, onRestored, onFresh }: { next: () => void; onRestored: () => void; onFresh: (fresh: boolean) => void }) {
  const t = useT();
  const status = useSyncStatus();
  const [phase, setPhase] = useState<'idle' | 'busy' | 'failed'>('idle');
  const settled = syncSettled(status);
  useEffect(() => {
    if (!settled) {
      onFresh(false);
      return;
    }
    let cancelled = false;
    void localCounts().then((n) => {
      if (cancelled) return;
      if (isRestored(n)) onRestored();
      else onFresh(true);
    });
    return () => {
      cancelled = true;
    };
    // Re-check after a retry completes (lastSyncedAt changes); the callbacks are stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, status.lastSyncedAt, status.state]);

  const connect = async () => {
    setPhase('busy');
    const ok = await connectGoogle().catch(() => false);
    setPhase(ok ? 'idle' : 'failed');
  };
  const busy = phase === 'busy' || status.redirecting;

  return (
    <StepPage art={<StepHero icon="cloud" tone={4} />} title={t('onboarding.sync.title')} hint={t('onboarding.sync.hint')}>
      <Stack gap="sm">
        {status.connected ? (
          <>
            <Card tone="success">
              <Row gap="md" role="status">
                <Text tone="success">{settled ? <Icon name="check-circle" size={26} /> : <Spinner size={26} />}</Text>
                <Fill>
                  <Text variant="bodyStrong" tone="success">
                    {!settled ? t('onboarding.sync.syncing') : status.account ? t('onboarding.sync.connected', { account: status.account }) : t('onboarding.sync.connectedNoAccount')}
                  </Text>
                </Fill>
              </Row>
            </Card>
            {settled && status.error ? (
              <Notice tone="danger" icon="alert-circle" role="alert" action={<Button label={t('common.actions.retry')} icon="refresh-cw" onClick={() => void syncNow()} />}>
                {status.error}
              </Notice>
            ) : null}
          </>
        ) : (
          <>
            <OptionCard primary icon="cloud" tone={4} title={busy ? t('onboarding.sync.connecting') : t('onboarding.sync.googleTitle')} body={t('onboarding.sync.googleBody')} busy={busy} onClick={() => void connect()} />
            {phase === 'failed' ? (
              <Notice tone="danger" icon="alert-circle" role="alert">
                {status.error ?? t('onboarding.sync.failed')}
              </Notice>
            ) : null}
            <OptionCard icon="smartphone" tone={7} title={phase === 'failed' ? t('onboarding.sync.continueOffline') : t('onboarding.sync.localTitle')} body={t('onboarding.sync.localBody')} onClick={next} />
          </>
        )}
        <Text variant="small" tone="muted" center>
          {t('onboarding.sync.changeAnytime')}
        </Text>
      </Stack>
    </StepPage>
  );
}

/** One-click install where the browser offers it, else the platform's own instructions; nothing once installed or where it cannot be. */
function InstallCard() {
  const t = useT();
  const kind = useInstallKind();
  if (!kind) return null;
  return (
    <Card tone="alt">
      <Row gap="lg">
        <IconTile icon="download" tone={3} />
        <Fill gap="2xs">
          <Text variant="bodyStrong">{t('common.install.title')}</Text>
          <Text variant="small" tone="muted">
            {t(kind === 'prompt' ? 'common.install.why' : kind === 'ios' ? 'common.install.ios' : 'common.install.safariMac')}
          </Text>
        </Fill>
        {kind === 'prompt' ? <Button label={t('common.install.action')} onClick={() => void install()} /> : null}
      </Row>
    </Card>
  );
}

export function FinishStep({ restored, busy, onSample }: { restored: boolean; busy: boolean; onSample?: () => void }) {
  const t = useT();
  const saved = useSettings();
  const { wide, split } = useLayout(); // the sidebar has Log lesson; phones have the + button
  const shown = saved.teacherName.trim();
  useEffect(() => play('milestone'), []); // the confetti has a chime
  const title = restored ? t('onboarding.finish.backTitle') : shown ? t('onboarding.finish.titleNamed', { name: shown }) : t('onboarding.finish.title');
  const art = (
    <Confetti>
      <Avatar name={shown} seed="teacher" avatar={saved.teacherAvatar} size={wide && split ? 176 : 132} />
    </Confetti>
  );
  return (
    <StepPage art={art} still title={title} hint={restored ? t('onboarding.finish.backSubtitle') : t(wide ? 'onboarding.finish.subtitleDesktop' : 'onboarding.finish.subtitle')}>
      <InstallCard />
      {onSample ? (
        <Row justify="center">
          <Button label={t('onboarding.finish.sample')} icon="database" onClick={onSample} loading={busy} />
        </Row>
      ) : null}
    </StepPage>
  );
}
