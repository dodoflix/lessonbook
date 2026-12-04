import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMeta, setMeta, transaction } from '@/db/db';
import { loadSampleData } from '@/db/sample';
import { useSettings } from '@/db/settings';
import { useT } from '@/i18n';
import { useSyncStatus } from '@/sync';
import { Button, Card, IconButton } from '@/ui/kit';
import { SlideIn } from '@/ui/motion';
import { radius, space, useLayout, useTheme } from '@/ui/theme';

import { Dots } from './Dots';
import { addStudent, type Draft, saveBilling, savePay, saveYou } from './data';
import { BillingStep, FinishStep, PayStep, StudentsStep, SyncStep, WelcomeStep, YouStep } from './Steps';
import { finishOnboarding } from './state';

// Sync comes first: nothing synced is written before it, so a restored account is never overwritten (see decide.ts).
const [WELCOME, SYNC, YOU, BILLING, PAY, STUDENTS, FINISH] = [0, 1, 2, 3, 4, 5, 6];
const STEPS = FINISH + 1;

export function OnboardingFlow() {
  const t = useT();
  const { c, sections } = useTheme();
  const { wide, height } = useLayout();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const [restored, setRestored] = useState(false);
  const { connected } = useSyncStatus();
  const saved = useSettings();

  // A web Google sign-in is a full-page redirect: resume where we left.
  useEffect(() => {
    void getMeta('onboarding_restored').then((v) => setRestored(v === '1'));
    void getMeta('onboarding_step').then((v) => setStep(Math.min(Math.max(Number(v) || 0, 0), FINISH)));
  }, []);

  const setPart = (p: Partial<Draft>) => setDraft((d) => ({ ...d, ...p }));
  const go = (to: number) => {
    setBack(to < (step ?? 0));
    setStep(to);
    void setMeta('onboarding_step', String(to));
  };
  /** The Google account already had data: skip setup, write nothing. */
  const onRestored = () => {
    setRestored(true);
    void setMeta('onboarding_restored', '1');
    go(FINISH);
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
    go(step + 1);
  };
  const finish = async (sample: boolean) => {
    setBusy(true);
    try {
      if (sample) await loadSampleData();
      await finishOnboarding();
      router.replace('/'); // the guard swaps screens; also fix the URL on web
    } finally {
      setBusy(false);
    }
  };

  // Enter = continue on web when no control (or just a choice) has focus (text fields use onSubmitEditing); never choose sync for the teacher.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (e.key !== 'Enter' || (el !== document.body && el?.getAttribute('role') !== 'radio')) return;
      e.stopPropagation(); // a focused choice would otherwise just re-select itself
      if (step === FINISH) void finish(false);
      else if (step !== SYNC) void next();
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  });

  if (step === null) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  // Steps whose content grows as choices are made start from a fixed top; centered, they would re-center (jump) on every addition.
  const grows = step === YOU || step === BILLING || step === PAY || step === STUDENTS;
  const body = (
    <>
      <View style={styles.header}>
        <View style={styles.side}>
          {step > WELCOME && step < FINISH ? <IconButton icon="arrow-left" label={t('onboarding.back')} onPress={() => go(step - 1)} /> : null}
        </View>
        <Dots step={step} total={STEPS} label={t('onboarding.progress', { step: step + 1, total: STEPS })} />
        <View style={[styles.side, { alignItems: 'flex-end' }]}>
          {step > WELCOME && step < FINISH && !(step === SYNC && connected) ? <Button kind="ghost" label={t('onboarding.skip')} onPress={() => go(step + 1)} /> : null}
        </View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.xl, paddingTop: grows ? space.xxxl * 2 : space.xl, paddingBottom: space.lg, flexGrow: 1, justifyContent: grows ? 'flex-start' : 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <SlideIn key={step} from={back ? -48 : 48} style={styles.content}>
          {step === WELCOME ? <WelcomeStep /> : null}
          {step === YOU ? <YouStep draft={draft} set={setPart} next={next} /> : null}
          {step === BILLING ? <BillingStep draft={draft} set={setPart} next={next} /> : null}
          {step === PAY ? <PayStep draft={draft} set={setPart} /> : null}
          {step === STUDENTS ? <StudentsStep draft={draft} set={setPart} /> : null}
          {step === SYNC ? <SyncStep next={next} onRestored={onRestored} /> : null}
          {step === FINISH ? <FinishStep restored={restored} /> : null}
        </SlideIn>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: space.xl }]}>
        {step === FINISH ? (
          <>
            <Button kind="primary" size="lg" label={t('onboarding.finish.start')} onPress={() => finish(false)} disabled={busy} />
            {restored ? null : <Button label={t('onboarding.finish.sample')} icon="database" onPress={() => finish(true)} loading={busy} />}
          </>
        ) : step !== SYNC ? (
          <Button kind="primary" size="lg" label={t('onboarding.next')} onPress={next} />
        ) : null}
      </View>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top, paddingBottom: insets.bottom, overflow: 'hidden' }}>
      {/* Own clipped layer: off-screen blobs must not make the root scrollable. */}
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
        {[0, 1, 2].map((i) => (
          <View key={i} style={[styles.blob, blobs[i], { backgroundColor: sections[BLOB_TINTS[i]].bg }]} />
        ))}
      </View>
      {wide ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Card padded={false} style={{ width: 560, height: Math.min(720, height - 48), overflow: 'hidden' }}>{body}</Card>
        </View>
      ) : (
        body
      )}
    </View>
  );
}

const BLOB_TINTS = ['today', 'students', 'calendar'] as const;
const blobs = [
  { width: 320, height: 320, top: -100, left: -90 },
  { width: 260, height: 260, bottom: -70, right: -80 },
  { width: 140, height: 140, top: '38%', right: -40 },
] as const;

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.lg, paddingTop: space.md, minHeight: 56 },
  side: { width: 88 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  footer: { paddingHorizontal: space.xl, gap: space.sm, width: '100%', maxWidth: 528, alignSelf: 'center' },
  blob: { position: 'absolute', borderRadius: radius.pill, opacity: 0.7 },
});
