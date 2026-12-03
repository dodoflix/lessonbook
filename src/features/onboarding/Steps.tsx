import { useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, { useReducedMotion, ZoomIn } from 'react-native-reanimated';

import { useSettings } from '@/db/settings';
import { AvatarCreator, avatarFromSeed, parseAvatar, randomAvatar, serializeAvatar } from '@/features/avatar';
import { LANGUAGES, chooseLanguage, useLanguage, useT } from '@/i18n';
import { connectGoogle, useSyncStatus } from '@/sync';
import { Avatar, Button, Chip, Field, Icon, type IconName, Text } from '@/ui/kit';
import { radius, space, useTheme } from '@/ui/theme';

import { Confetti } from './Confetti';

/** Values the teacher touched; undefined = untouched, so saved settings (e.g. after a reload) show through. */
export interface Draft {
  name?: string;
  rate?: string;
  currency?: string;
  avatar?: string;
}
type SetDraft = (patch: Draft) => void;

const CURRENCIES = ['TRY', 'USD', 'EUR', 'GBP'];

/** Entrance pop for hero elements; instant under reduced motion. */
function usePop(delay = 0) {
  const reduced = useReducedMotion();
  return reduced ? undefined : ZoomIn.springify().damping(12).delay(delay);
}

function Hero({ icon, delay }: { icon: IconName; delay?: number }) {
  const { c } = useTheme();
  const entering = usePop(delay);
  return (
    <Animated.View
      entering={entering}
      style={{ width: 88, height: 88, borderRadius: 28, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' }}>
      <Icon name={icon} size={42} color={c.accentText} />
    </Animated.View>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  const { c } = useTheme();
  return (
    <View style={{ gap: space.sm, alignItems: 'center' }}>
      <Text variant="display" style={{ textAlign: 'center' }}>{title}</Text>
      {subtitle ? <Text color={c.muted} style={{ textAlign: 'center', maxWidth: 420 }}>{subtitle}</Text> : null}
    </View>
  );
}

export function WelcomeStep() {
  const t = useT();
  const { c } = useTheme();
  const lang = useLanguage();
  return (
    <View style={{ gap: space.xl }}>
      <Hero icon="book-open" />
      <Heading title={t('onboarding.welcome.title')} subtitle={t('onboarding.welcome.subtitle')} />
      <View style={{ gap: space.md }}>
        <Text variant="label" color={c.muted} style={{ textAlign: 'center' }}>{t('onboarding.welcome.language')}</Text>
        <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: space.md }}>
          {LANGUAGES.map((l) => {
            const on = l.code === lang;
            return (
              <Pressable
                key={l.code}
                accessibilityRole="radio"
                accessibilityState={{ selected: on }}
                accessibilityLabel={l.name}
                onPress={() => chooseLanguage(l.code)}
                style={({ pressed }) => [
                  {
                    flex: 1,
                    minHeight: 92,
                    borderRadius: radius.lg,
                    borderWidth: 2,
                    borderColor: on ? c.accent : 'transparent',
                    backgroundColor: on ? c.accentSoft : c.surfaceAlt,
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: space.xs,
                  },
                  pressed && { transform: [{ scale: 0.97 }] },
                ]}>
                <Text variant="title" color={on ? c.accent : c.text}>{l.code.toUpperCase()}</Text>
                <Text variant="label" color={on ? c.accent : c.muted}>{l.name}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

export function ProfileStep({ draft, set, next }: { draft: Draft; set: SetDraft; next: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const saved = useSettings();
  const [customizing, setCustomizing] = useState(false);

  const name = draft.name ?? saved.teacherName;
  const currency = draft.currency ?? saved.currency;
  const rate = draft.rate ?? (saved.defaultRateCents ? String(saved.defaultRateCents / 100) : '');
  const avatar = draft.avatar ?? saved.teacherAvatar;
  const spec = parseAvatar(avatar) ?? avatarFromSeed('teacher');
  const currencies = CURRENCIES.includes(currency) ? CURRENCIES : [currency, ...CURRENCIES];

  return (
    <View style={{ gap: space.xl }}>
      <Heading title={t('onboarding.profile.title')} subtitle={t('onboarding.profile.subtitle')} />

      <View style={{ gap: space.md, alignItems: 'center' }}>
        <Text variant="label" color={c.muted}>{t('onboarding.profile.character')}</Text>
        {customizing ? (
          <View style={{ alignSelf: 'stretch', gap: space.md, alignItems: 'center' }}>
            <Button icon="check" kind="primary" label={t('onboarding.profile.done')} onPress={() => setCustomizing(false)} />
            <AvatarCreator value={spec} onChange={(s) => set({ avatar: serializeAvatar(s) })} />
          </View>
        ) : (
          <>
            <Avatar name={name} seed="teacher" avatar={avatar} size={120} />
            <View style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button icon="shuffle" label={t('onboarding.profile.randomize')} onPress={() => set({ avatar: serializeAvatar(randomAvatar()) })} />
              <Button icon="sliders" label={t('onboarding.profile.customize')} onPress={() => setCustomizing(true)} />
            </View>
          </>
        )}
      </View>

      <Field
        label={t('onboarding.profile.name')}
        placeholder={t('onboarding.profile.namePlaceholder')}
        value={name}
        onChangeText={(v) => set({ name: v })}
        autoFocus
        autoCapitalize="words"
        autoComplete="name"
        returnKeyType="next"
        onSubmitEditing={next}
      />
      <View style={{ gap: space.md }}>
        <Field
          label={t('onboarding.profile.rate')}
          hint={t('onboarding.profile.rateHint')}
          value={rate}
          onChangeText={(v) => set({ rate: v })}
          inputMode="decimal"
          placeholder="0"
          returnKeyType="done"
          onSubmitEditing={next}
        />
        <View accessibilityRole="radiogroup" accessibilityLabel={t('onboarding.profile.currency')} style={{ flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' }}>
          {currencies.map((code) => (
            <Chip key={code} label={code} selected={code === currency} onPress={() => set({ currency: code })} />
          ))}
        </View>
      </View>
    </View>
  );
}

function Option({ icon, title, body, onPress, busy, accent }: { icon: IconName; title: string; body: string; onPress: () => void; busy?: boolean; accent?: boolean }) {
  const { c } = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={body}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: space.lg,
          padding: space.lg,
          minHeight: 88,
          borderRadius: radius.lg,
          borderWidth: 2,
          borderColor: accent ? c.accent : 'transparent',
          backgroundColor: accent ? c.accentSoft : c.surfaceAlt,
        },
        pressed && { transform: [{ scale: 0.98 }] },
      ]}>
      <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: accent ? c.accent : c.surface, alignItems: 'center', justifyContent: 'center' }}>
        {busy ? <ActivityIndicator color={c.accentText} /> : <Icon name={icon} size={24} color={accent ? c.accentText : c.accent} />}
      </View>
      <View style={{ flex: 1, gap: space.xs }}>
        <Text variant="bodyStrong">{title}</Text>
        <Text variant="small" color={c.muted}>{body}</Text>
      </View>
    </Pressable>
  );
}

export function SyncStep({ next }: { next: () => void }) {
  const t = useT();
  const { c } = useTheme();
  const status = useSyncStatus();
  const [phase, setPhase] = useState<'idle' | 'busy' | 'failed'>('idle');

  const connect = async () => {
    setPhase('busy');
    const ok = await connectGoogle().catch(() => false);
    setPhase(ok ? 'idle' : 'failed');
  };

  return (
    <View style={{ gap: space.xl }}>
      <Hero icon="cloud" />
      <Heading title={t('onboarding.sync.title')} subtitle={t('onboarding.sync.subtitle')} />
      <View style={{ gap: space.md }}>
        {status.connected ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.successSoft }}>
            <Icon name="check-circle" size={26} color={c.success} />
            <Text variant="bodyStrong" color={c.success} style={{ flex: 1 }}>
              {status.account ? t('onboarding.sync.connected', { account: status.account }) : t('onboarding.sync.connectedNoAccount')}
            </Text>
          </View>
        ) : (
          <>
            <Option
              accent
              icon="cloud"
              title={phase === 'busy' ? t('onboarding.sync.connecting') : t('onboarding.sync.googleTitle')}
              body={t('onboarding.sync.googleBody')}
              busy={phase === 'busy'}
              onPress={connect}
            />
            {phase === 'failed' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: c.dangerSoft }} accessibilityLiveRegion="polite">
                <Icon name="alert-circle" size={20} color={c.danger} />
                <Text variant="small" color={c.danger} style={{ flex: 1 }}>{status.error ?? t('onboarding.sync.failed')}</Text>
              </View>
            ) : null}
            <Option
              icon="smartphone"
              title={phase === 'failed' ? t('onboarding.sync.continueOffline') : t('onboarding.sync.localTitle')}
              body={t('onboarding.sync.localBody')}
              onPress={next}
            />
          </>
        )}
        <Text variant="small" color={c.muted} style={{ textAlign: 'center' }}>{t('onboarding.sync.changeAnytime')}</Text>
      </View>
    </View>
  );
}

export function FinishStep() {
  const t = useT();
  const saved = useSettings();
  const bounce = usePop(120);
  const shown = saved.teacherName.trim();
  return (
    <View style={{ gap: space.xl, alignItems: 'center', paddingTop: space.xl }}>
      <View style={{ alignItems: 'center', justifyContent: 'center', width: 180, height: 180 }}>
        <Confetti />
        <Animated.View entering={bounce}>
          <Avatar name={shown} seed="teacher" avatar={saved.teacherAvatar} size={120} />
        </Animated.View>
      </View>
      <Heading
        title={shown ? t('onboarding.finish.titleNamed', { name: shown }) : t('onboarding.finish.title')}
        subtitle={t('onboarding.finish.subtitle')}
      />
    </View>
  );
}
