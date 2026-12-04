import { useEffect, useRef, useState } from 'react';

import { getMeta, setMeta } from '@/db/db';
import { loadSampleData } from '@/db/sample';
import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';
import { navigate } from '@/nav';
import { useSyncStatus } from '@/sync';
import { Button, IconButton, SlideIn, Text } from '@/ui/kit';

import { addStudent, type Draft, saveBilling, savePay, saveYou } from './data';
import styles from './Onboarding.module.css';
import { BillingStep, FinishStep, PayStep, StudentsStep, SyncStep, WelcomeStep, YouStep } from './Steps';
import { finishOnboarding } from './state';

// Sync comes first: nothing synced is written before it, so a restored account is never overwritten (see decide.ts).
const [WELCOME, SYNC, YOU, BILLING, PAY, STUDENTS, FINISH] = [0, 1, 2, 3, 4, 5, 6];
const STEPS = FINISH + 1;
const BLOBS = [
  { tint: 'today', size: 320, top: -100, left: -90 },
  { tint: 'students', size: 260, bottom: -70, right: -80 },
  { tint: 'calendar', size: 140, top: '38%', right: -40 },
] as const;

function Dots({ step }: { step: number }) {
  const t = useT();
  return (
    <div className={styles.dots} role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-label={t('onboarding.progress', { step: step + 1, total: STEPS })}>
      <Text variant="caption" tabular tone="muted" className={styles.count}>{`${step + 1}/${STEPS}`}</Text>
      {Array.from({ length: STEPS }, (_, i) => (
        <span key={i} className={[styles.dot, i < step && styles.done, i === step && styles.active].filter(Boolean).join(' ')} />
      ))}
    </div>
  );
}

export function OnboardingFlow() {
  const t = useT();
  const [step, setStep] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const { connected } = useSyncStatus();
  const saved = useSettings();
  const scroll = useRef<HTMLDivElement>(null);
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

  // New step: a text field grabs focus itself (autoFocus); otherwise the heading, so screen readers announce the step.
  useEffect(() => {
    if (step !== null && !scroll.current?.querySelector('input[data-autofocus]')) scroll.current?.querySelector('h1')?.focus({ preventScroll: true });
  }, [step]);

  const setPart = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  // Save first, then move (in click order): a reload right after the screen changes must resume on that screen.
  const go = (wanted: number) => {
    const to = Math.min(Math.max(wanted, 0), FINISH);
    const back = to < target.current;
    target.current = to;
    const move = moves.current.then(async () => {
      await setMeta('onboarding_step', String(to));
      setBack(back);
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
      if (step === FINISH) void finish(false);
      else if (step !== SYNC) void next();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  if (step === null) return <div className={styles.root} />;

  const grows = step === YOU || step === BILLING || step === PAY || step === STUDENTS;
  return (
    <div className={styles.root} data-section="today">
      <div className={styles.blobs} aria-hidden>
        {BLOBS.map((b) => (
          <span key={b.tint} data-section={b.tint} className={styles.blob} style={{ width: b.size, height: b.size, ...('top' in b ? { top: b.top } : { bottom: b.bottom }), ...('left' in b ? { left: b.left } : { right: b.right }) }} />
        ))}
      </div>
      <div className={styles.panel}>
        <header className={styles.header}>
          <div className={styles.side}>{step > WELCOME && step < FINISH ? <IconButton icon="arrow-left" label={t('onboarding.back')} onClick={() => void go(target.current - 1)} /> : null}</div>
          <Dots step={step} />
          <div className={styles.side}>{step > WELCOME && step < FINISH && !(step === SYNC && connected) ? <Button kind="ghost" label={t('onboarding.skip')} onClick={() => void go(target.current + 1)} /> : null}</div>
        </header>
        <div ref={scroll} className={styles.scroll}>
          <SlideIn key={step} from={back ? -48 : 48} className={[styles.content, grows && styles.top].filter(Boolean).join(' ')}>
            {step === WELCOME ? <WelcomeStep /> : null}
            {step === SYNC ? <SyncStep next={next} onRestored={onRestored} /> : null}
            {step === YOU ? <YouStep draft={draft} set={setPart} next={next} /> : null}
            {step === BILLING ? <BillingStep draft={draft} set={setPart} next={next} /> : null}
            {step === PAY ? <PayStep draft={draft} set={setPart} /> : null}
            {step === STUDENTS ? <StudentsStep draft={draft} set={setPart} /> : null}
            {step === FINISH ? <FinishStep restored={restored} /> : null}
          </SlideIn>
        </div>
        <div className={styles.footer}>
          {step === FINISH ? (
            <>
              <Button kind="primary" size="lg" label={t('onboarding.finish.start')} onClick={() => void finish(false)} disabled={busy} />
              {restored ? null : <Button label={t('onboarding.finish.sample')} icon="database" onClick={() => void finish(true)} loading={busy} />}
            </>
          ) : step !== SYNC ? (
            <Button kind="primary" size="lg" label={t('onboarding.next')} onClick={() => void next()} />
          ) : null}
        </div>
      </div>
    </div>
  );
}
