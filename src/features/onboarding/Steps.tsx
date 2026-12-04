import { type KeyboardEvent, type ReactNode, useEffect, useState } from 'react';

import { useQuery } from '@/db/db';
import { useSettings } from '@/db/settings';
import { AvatarCreator, avatarFromSeed, parseAvatar, randomAvatar, serializeAvatar } from '@/features/avatar';
import { typedAmount } from '@/features/money/amount';
import { PaydayField } from '@/features/money/PaydayField';
import { chooseLanguage, LANGUAGES, useLanguage, useT } from '@/i18n';
import { connectGoogle, syncNow, useSyncStatus } from '@/sync';
import { CurrencySelect } from '@/ui/currency';
import { Avatar, Button, Chip, ChipGrid, Field, Icon, type IconName, Pop, Text } from '@/ui/kit';

import { addStudent, type Draft, localCounts, removeStudent } from './data';
import { isRestored, syncSettled } from './decide';
import styles from './Onboarding.module.css';
import { Choice, ChoiceCard, Confetti, Crew, Heading, Hero } from './parts';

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
    <>
      <Crew />
      <Heading title={t('onboarding.welcome.title')} subtitle={t('onboarding.welcome.subtitle')} />
      <div role="radiogroup" aria-label={t('onboarding.welcome.language')} className={styles.choices}>
        {LANGUAGES.map((l) => (
          <Choice key={l.code} name="language" value={l.code} checked={l.code === lang} onSelect={() => void chooseLanguage(l.code)} className={styles.lang}>
            <Text variant="title" color="inherit">
              {l.code.toUpperCase()}
            </Text>
            <Text variant="label" tone="muted">
              {l.name}
            </Text>
          </Choice>
        ))}
      </div>
    </>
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
    <>
      <Heading title={t('onboarding.profile.title')} />
      {customizing ? (
        <div className={styles.center}>
          <Button icon="check" kind="primary" label={t('onboarding.profile.done')} onClick={() => setCustomizing(false)} />
          <AvatarCreator value={spec} onChange={(s) => set({ avatar: serializeAvatar(s) })} />
        </div>
      ) : (
        <div className={styles.center}>
          <button type="button" className={styles.shuffle} aria-label={t('onboarding.profile.randomize')} onClick={shuffle}>
            <Avatar name={name} seed="teacher" avatar={avatar} size={132} />
          </button>
          <div className={styles.wrap}>
            <Button icon="shuffle" label={t('onboarding.profile.randomize')} onClick={shuffle} />
            <Button icon="sliders" label={t('onboarding.profile.customize')} onClick={() => setCustomizing(true)} />
          </div>
        </div>
      )}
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
    </>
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
    <>
      <Heading title={t('onboarding.billing.title')} />
      <div role="radiogroup" aria-label={t('onboarding.billing.title')} className={styles.choices}>
        <ChoiceCard name="unit" value="hour" icon="clock" tint="today" title={t('onboarding.billing.hour')} hint={t('onboarding.billing.hourHint')} checked={unit === 'hour'} onSelect={() => set({ unit: 'hour' })} />
        <ChoiceCard name="unit" value="lesson" icon="tag" tint="students" title={t('onboarding.billing.lesson')} hint={t('onboarding.billing.lessonHint')} checked={unit === 'lesson'} onSelect={() => set({ unit: 'lesson' })} />
      </div>
      <div className={styles.row}>
        <Field
          label={unit === 'lesson' ? t('onboarding.billing.lessonPrice') : t('onboarding.billing.hourRate')}
          value={rate}
          onChangeText={(v) => set({ rate: v })}
          inputMode="decimal"
          placeholder="0"
          enterKeyHint="done"
          onKeyDown={onEnter(next)}
        />
        <CurrencySelect value={currency} onChange={(code) => set({ currency: code })} />
      </div>
      {/* Below the rate row: revealing it moves nothing that is already on screen. */}
      {unit === 'lesson' ? (
        <div className={styles.group}>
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
        </div>
      ) : null}
    </>
  );
}

export function PayStep({ draft, set }: { draft: Draft; set: SetDraft }) {
  const t = useT();
  const saved = useSettings();
  const mode = draft.payMode ?? saved.payMode;
  const day = draft.payday ?? saved.paydayDay;
  return (
    <>
      <Heading title={t('onboarding.pay.title')} />
      <div role="radiogroup" aria-label={t('onboarding.pay.title')} className={styles.choices}>
        <ChoiceCard name="pay" value="per_account" icon="users" tint="students" title={t('onboarding.pay.each')} hint={t('onboarding.pay.eachHint')} checked={mode === 'per_account'} onSelect={() => set({ payMode: 'per_account' })} />
        <ChoiceCard name="pay" value="payday" icon="calendar" tint="money" title={t('onboarding.pay.monthly')} hint={t('onboarding.pay.monthlyHint')} checked={mode === 'payday'} onSelect={() => set({ payMode: 'payday' })} />
      </div>
      {mode === 'payday' ? <PaydayField label={t('onboarding.pay.payday')} lastLabel={t('onboarding.pay.lastDay')} value={day} onChange={(d) => set({ payday: d })} /> : null}
    </>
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
    <>
      <Heading title={t('onboarding.students.title')} subtitle={t('onboarding.students.hint')} />
      <form
        className={styles.add}
        onSubmit={(e) => {
          e.preventDefault();
          add();
        }}>
        <Field
          aria-label={t('onboarding.students.placeholder')}
          placeholder={t('onboarding.students.placeholder')}
          value={text}
          onChangeText={(v) => set({ pending: v })}
          autoFocus
          autoCapitalize="words"
          enterKeyHint="done"
        />
        <Button type="submit" kind="primary" icon="plus" label={t('onboarding.students.add')} disabled={!text.trim()} />
      </form>
      {rows.length ? (
        <div className={styles.group}>
          <ul className={styles.wrap} aria-live="polite">
            {rows.map((s) => (
              <li key={s.id} className={styles.pill}>
                <Avatar name={s.name} seed={s.id} avatar={s.avatar} size={30} />
                <Text variant="label" lines={1}>
                  {s.name}
                </Text>
                <button type="button" className={styles.remove} aria-label={t('onboarding.students.remove', { name: s.name })} onClick={() => void removeStudent(s.id)}>
                  <Icon name="x" size={16} />
                </button>
              </li>
            ))}
          </ul>
          <Text variant="small" tone="muted" center>
            {t('onboarding.students.count', { count: rows.length })}
          </Text>
        </div>
      ) : null}
    </>
  );
}

function Option({ icon, title, body, onClick, busy, primary }: { icon: IconName; title: string; body: string; onClick: () => void; busy?: boolean; primary?: boolean }) {
  return (
    <button type="button" data-section={primary ? 'settings' : 'money'} className={[styles.option, primary && styles.primary].filter(Boolean).join(' ')} disabled={busy} aria-busy={busy || undefined} onClick={onClick}>
      <span className={styles.tile}>{busy ? <span className={styles.spinner} aria-hidden /> : <Icon name={icon} size={28} />}</span>
      <span className={styles.optionText}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" tone="muted">
          {body}
        </Text>
      </span>
    </button>
  );
}

function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div role="alert" className={styles.problem}>
      <div>
        <Icon name="alert-circle" size={20} />
        <Text variant="small" color="inherit">
          {children}
        </Text>
      </div>
      {action}
    </div>
  );
}

/**
 * Sync choice. Runs BEFORE any setup so nothing synced has been written yet: after a Google sign-in
 * and the first sync round, rows that exist locally can only have been restored from Drive, and then
 * setup is skipped (`onRestored`). Otherwise the teacher continues with `next`.
 */
export function SyncStep({ next, onRestored }: { next: () => void; onRestored: () => void }) {
  const t = useT();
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
    // Re-check after a retry completes (lastSyncedAt changes); onRestored is stable per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settled, status.lastSyncedAt, status.state]);

  const connect = async () => {
    setPhase('busy');
    const ok = await connectGoogle().catch(() => false);
    setPhase(ok ? 'idle' : 'failed');
  };

  return (
    <>
      <Hero icon="cloud" tint="settings" />
      <Heading title={t('onboarding.sync.title')} />
      <div className={styles.group}>
        {status.connected ? (
          <>
            <div className={styles.status} role="status">
              {settled ? <Icon name="check-circle" size={26} /> : <span className={styles.spinner} aria-hidden />}
              <Text variant="bodyStrong" color="inherit">
                {!settled ? t('onboarding.sync.syncing') : status.account ? t('onboarding.sync.connected', { account: status.account }) : t('onboarding.sync.connectedNoAccount')}
              </Text>
            </div>
            {settled && status.error ? (
              <Notice action={<Button label={t('common.actions.retry')} icon="refresh-cw" onClick={() => void syncNow()} />}>{status.error}</Notice>
            ) : null}
            {fresh ? <Button kind="primary" size="lg" label={t('onboarding.next')} onClick={next} /> : null}
          </>
        ) : (
          <>
            <Option primary icon="cloud" title={phase === 'busy' ? t('onboarding.sync.connecting') : t('onboarding.sync.googleTitle')} body={t('onboarding.sync.googleBody')} busy={phase === 'busy'} onClick={() => void connect()} />
            {phase === 'failed' ? <Notice>{status.error ?? t('onboarding.sync.failed')}</Notice> : null}
            <Option icon="smartphone" title={phase === 'failed' ? t('onboarding.sync.continueOffline') : t('onboarding.sync.localTitle')} body={t('onboarding.sync.localBody')} onClick={next} />
          </>
        )}
        <Text variant="small" tone="muted" center>
          {t('onboarding.sync.changeAnytime')}
        </Text>
      </div>
    </>
  );
}

export function FinishStep({ restored }: { restored: boolean }) {
  const t = useT();
  const saved = useSettings();
  const shown = saved.teacherName.trim();
  const title = restored ? t('onboarding.finish.backTitle') : shown ? t('onboarding.finish.titleNamed', { name: shown }) : t('onboarding.finish.title');
  return (
    <>
      <div className={styles.finish}>
        <Confetti />
        <Pop delay={120}>
          <Avatar name={shown} seed="teacher" avatar={saved.teacherAvatar} size={132} />
        </Pop>
      </div>
      <Heading title={title} subtitle={restored ? t('onboarding.finish.backSubtitle') : t('onboarding.finish.subtitle')} />
    </>
  );
}
