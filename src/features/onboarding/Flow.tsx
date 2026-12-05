import { useEffect, useRef, useState } from 'react';

import { getMeta, setMeta } from '@/db/db';
import { loadSampleData, useHasSampleData } from '@/db/sample';
import { useSettings } from '@/db/settings';
import { randomAvatarJson } from '@/features/avatar';
import { useT } from '@/i18n';
import { navigate } from '@/nav';
import { useSyncStatus } from '@/sync';
import { Button, StepFrame, StepHeading, StepProgress, useLayout } from '@/ui/kit';

import { addStudent, type Draft, saveBilling, savePay, saveYou } from './data';
import { BILLING, chrome, FINISH, PAY, PRIVACY, REMINDERS, STEPS, STUDENTS, SYNC, WELCOME, YOU } from './decide';
import { BillingStep, CustomizeStep, FinishStep, PayStep, PrivacyStep, RemindersStep, StudentsStep, SyncStep, WelcomeStep, YouStep } from './Steps';
import { finishOnboarding } from './state';

export function OnboardingFlow() {
  const t = useT();
  const [step, setStep] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const [customizing, setCustomizing] = useState(false);
  const [fresh, setFresh] = useState(false);
  const { wide, split } = useLayout();
  const pane = wide && split; // two panes only where the form still gets a comfortable column
  const { connected } = useSyncStatus();
  const saved = useSettings();
  const hasSample = useHasSampleData();
  const scroll = useRef<HTMLDivElement>(null);
  const editor = useRef<HTMLDivElement>(null);
  /** The step the queued moves lead to, ahead of `step` while a save is in flight. */
  const target = useRef(0);
  const moves = useRef(Promise.resolve());

  // A Google sign-in is a full-page redirect: resume where we left.
  useEffect(() => {
    void getMeta('onboarding_restored').then((v) => setRestored(v === '1'));
    void getMeta('onboarding_step').then((v) => {
      target.current = Math.min(Math.max(Number(v) || 0, 0), FINISH);
      setStep(target.current);
    });
  }, []);

  // New step (or the character editor opening/closing): a text field grabs focus itself (autoFocus); otherwise the heading, so screen readers announce it.
  // Always from the top: the scroll region is shared by every step.
  useEffect(() => {
    const area = customizing ? editor.current : scroll.current;
    if (step === null || !area) return;
    area.scrollTo(0, 0);
    if (!area.querySelector('input[data-autofocus]')) area.querySelector('h1')?.focus({ preventScroll: true });
  }, [step, customizing]);

  // A teacher with no saved character starts from a random one (not the seed fallback). It lives in the draft, so it stays the same on re-renders and Back, and Continue saves it.
  useEffect(() => {
    if (step === YOU && !draft.avatar && !saved.teacherAvatar) setDraft((d) => ({ ...d, avatar: d.avatar ?? randomAvatarJson() }));
  }, [step, draft.avatar, saved.teacherAvatar]);

  const setPart = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  // Save first, then move (in click order): a reload right after the screen changes must resume on that screen.
  const go = (wanted: number) => {
    const to = Math.min(Math.max(wanted, 0), FINISH);
    const back = to < target.current;
    target.current = to;
    const move = moves.current.then(async () => {
      await setMeta('onboarding_step', String(to));
      setBack(back);
      setCustomizing(false);
      setStep(to);
    });
    moves.current = move.catch(() => {});
    return move;
  };
  /** The Google account already had data: skip setup, write nothing. */
  const onRestored = () => {
    setRestored(true);
    void setMeta('onboarding_restored', '1');
    void go(FINISH);
  };
  const next = async () => {
    if (step === null || step >= FINISH) return;
    if (step === YOU) await saveYou(draft);
    if (step === BILLING) await saveBilling(draft, { unit: saved.billingUnit, currency: saved.currency });
    if (step === PAY) await savePay(draft, { mode: saved.payMode, day: saved.paydayDay });
    if (step === STUDENTS && draft.pending?.trim()) {
      await addStudent(draft.pending);
      setDraft((d) => ({ ...d, pending: '' }));
    }
    await go(step + 1);
  };
  const finish = async (sample: boolean) => {
    setBusy(true);
    try {
      if (sample) await loadSampleData();
      await finishOnboarding();
      navigate('/', { replace: true }); // the gate swaps screens; also fixes the URL
    } finally {
      setBusy(false);
    }
  };

  // Enter = continue when no control (or just a radio choice) has focus; never choose sync for the teacher.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (e.key !== 'Enter' || e.isComposing || (el !== document.body && !(el instanceof HTMLInputElement && el.type === 'radio'))) return;
      e.stopPropagation();
      if (customizing) setCustomizing(false);
      else if (step === FINISH) void finish(false);
      else if (step !== SYNC) void next();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  const ui = step === null ? null : chrome(step, { connected });
  if (step === null || !ui) return <StepFrame data-section="today" loading progress={null} stepKey={0} />;
  const center = step === WELCOME || step === SYNC || step === FINISH;
  const goBack = () => void go(target.current - 1);
  return (
    <StepFrame
      data-section="today"
      stepKey={`${step}${customizing}`}
      fromEnd={back}
      center={center}
      pane={pane}
      scrollRef={scroll}
      progress={<StepProgress step={step} total={STEPS} label={t('onboarding.progress', { step: step + 1, total: STEPS })} />}
      action={<Button kind="ghost" label={t('onboarding.skip')} onClick={() => void go(FINISH)} />}
      actionHidden={!ui.skip}
      back={step !== FINISH && ui.back ? <Button size="lg" icon="arrow-left" label={t('onboarding.back')} onClick={goBack} /> : null}
      primary={
        step === FINISH ? (
          <Button kind="primary" size="lg" block label={t('onboarding.finish.start')} onClick={() => void finish(false)} disabled={busy} />
        ) : step !== SYNC || (connected && fresh) ? (
          <Button kind="primary" size="lg" block label={t('onboarding.next')} onClick={() => void next()} />
        ) : null
      }
      overlay={
        customizing
          ? {
              title: <StepHeading title={t('onboarding.profile.customizeTitle')} />,
              scrollRef: editor,
              primary: <Button kind="primary" size="lg" block icon="check" label={t('onboarding.profile.done')} onClick={() => setCustomizing(false)} />,
              children: <CustomizeStep draft={draft} set={setPart} />,
            }
          : undefined
      }>
      {step === WELCOME ? <WelcomeStep /> : null}
      {step === SYNC ? <SyncStep next={next} onRestored={onRestored} onFresh={setFresh} /> : null}
      {step === YOU ? <YouStep draft={draft} set={setPart} next={next} setCustomizing={setCustomizing} /> : null}
      {step === BILLING ? <BillingStep draft={draft} set={setPart} next={next} /> : null}
      {step === PAY ? <PayStep draft={draft} set={setPart} /> : null}
      {step === PRIVACY ? <PrivacyStep /> : null}
      {step === REMINDERS ? <RemindersStep /> : null}
      {step === STUDENTS ? <StudentsStep draft={draft} set={setPart} /> : null}
      {step === FINISH ? <FinishStep restored={restored} busy={busy} onSample={restored || hasSample !== false ? undefined : () => void finish(true)} /> : null}
    </StepFrame>
  );
}
