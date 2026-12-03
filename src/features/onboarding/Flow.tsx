import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { Easing, FadeIn, Keyframe, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { getMeta, setMeta, transaction } from '@/db/db';
import { loadSampleData } from '@/db/sample';
import { setSetting } from '@/db/settings';
import { parseMoney } from '@/domain/money';
import { useT } from '@/i18n';
import { useSyncStatus } from '@/sync';
import { Button, Card, IconButton } from '@/ui/kit';
import { radius, space, useLayout, useTheme } from '@/ui/theme';

import { Dots } from './Dots';
import { type Draft, FinishStep, ProfileStep, SyncStep, WelcomeStep } from './Steps';
import { finishOnboarding } from './state';

const STEPS = 4;
const [WELCOME, PROFILE, SYNC, FINISH] = [0, 1, 2, 3];

const slide = (from: number) =>
  new Keyframe({
    0: { opacity: 0, transform: [{ translateX: from }] },
    100: { opacity: 1, transform: [{ translateX: 0 }], easing: Easing.out(Easing.cubic) },
  }).duration(320);
const forward = slide(48);
const backward = slide(-48);

/** Persist whatever the teacher entered on the profile step. Blank fields never overwrite saved values. */
function saveProfile(d: Draft) {
  return transaction(async () => {
    const name = d.name?.trim();
    if (name) await setSetting('teacherName', name);
    const cents = d.rate ? parseMoney(d.rate) : null;
    if (cents !== null && cents >= 0) await setSetting('defaultRateCents', cents);
    if (d.currency) await setSetting('currency', d.currency);
    if (d.avatar) await setSetting('teacherAvatar', d.avatar);
  });
}

export function OnboardingFlow() {
  const t = useT();
  const { c, palette } = useTheme();
  const { wide, height } = useLayout();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const [step, setStep] = useState<number | null>(null);
  const [back, setBack] = useState(false);
  const [draft, setDraft] = useState<Draft>({});
  const [busy, setBusy] = useState(false);
  const { connected } = useSyncStatus();

  // A web Google sign-in is a full-page redirect: resume where we left.
  useEffect(() => {
    getMeta('onboarding_step').then((v) => setStep(Math.min(Math.max(Number(v) || 0, 0), FINISH)));
  }, []);

  const go = (to: number) => {
    setBack(to < (step ?? 0));
    setStep(to);
    void setMeta('onboarding_step', String(to));
  };
  const next = async () => {
    if (step === null || step >= FINISH) return;
    if (step === PROFILE) await saveProfile(draft);
    go(step + 1);
  };
  const finish = async (sample: boolean) => {
    setBusy(true);
    try {
      if (sample) await loadSampleData();
      await finishOnboarding();
    } finally {
      setBusy(false);
    }
  };

  // Enter = continue on web when no control (or only a choice chip) has focus (text fields use onSubmitEditing); never choose sync for the teacher.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const el = document.activeElement;
      if (e.key !== 'Enter' || (el !== document.body && el?.getAttribute('role') !== 'radio')) return;
      if (step === FINISH) void finish(false);
      else if (step !== SYNC) void next();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  if (step === null) return <View style={{ flex: 1, backgroundColor: c.bg }} />;

  const body = (
    <>
      <View style={styles.header}>
        <View style={styles.side}>
          {step > WELCOME && step < FINISH ? <IconButton icon="arrow-left" label={t('onboarding.back')} onPress={() => go(step - 1)} /> : null}
        </View>
        <Dots step={step} total={STEPS} label={t('onboarding.progress', { step: step + 1, total: STEPS })} />
        <View style={[styles.side, { alignItems: 'flex-end' }]}>
          {step === PROFILE || step === SYNC ? <Button kind="ghost" label={t('onboarding.skip')} onPress={() => go(step + 1)} /> : null}
        </View>
      </View>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: space.xl, paddingBottom: space.lg, flexGrow: 1, justifyContent: 'center' }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        <Animated.View key={step} entering={reduced ? FadeIn.duration(150) : back ? backward : forward} style={styles.content}>
          {step === WELCOME ? <WelcomeStep /> : null}
          {step === PROFILE ? <ProfileStep draft={draft} set={(p) => setDraft((d) => ({ ...d, ...p }))} next={next} /> : null}
          {step === SYNC ? <SyncStep next={next} /> : null}
          {step === FINISH ? <FinishStep /> : null}
        </Animated.View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: space.xl }]}>
        {step === FINISH ? (
          <>
            <Button kind="primary" size="lg" label={t('onboarding.finish.start')} onPress={() => finish(false)} disabled={busy} />
            <Button label={t('onboarding.finish.sample')} icon="database" onPress={() => finish(true)} loading={busy} />
          </>
        ) : step !== SYNC || connected ? (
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
          <Animated.View
            key={i}
            entering={reduced ? undefined : FadeIn.duration(600).delay(i * 120)}
            style={[styles.blob, blobs[i], { backgroundColor: palette[(i * 2 + 1) % palette.length].bg }]}
          />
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
