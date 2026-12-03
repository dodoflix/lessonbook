import type { ReactNode } from 'react';
import { Linking, Pressable, View } from 'react-native';

import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { EmptyState, Icon, Loading, Section, Text } from '@/ui/kit';
import { space, useLayout, useTheme } from '@/ui/theme';

import { contactUrl } from './logic';

/** Avatar + name block at the top of a detail page, with room for contact lines and stats. */
export function DetailHeader({ avatar, title, subtitle, children }: { avatar: ReactNode; title: string; subtitle?: string; children?: ReactNode }) {
  const { sections } = useTheme();
  const { wide } = useLayout();
  return (
    <View style={{ paddingTop: wide ? space.xxl : space.sm, gap: space.md }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg }}>
        {avatar}
        <View style={{ flex: 1 }}>
          <Text variant={wide ? 'display' : 'title'} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text variant="bodyStrong" color={sections.students.fg}>{subtitle}</Text> : null}
        </View>
      </View>
      {children}
    </View>
  );
}

/** Phone / email that opens the dialer or mail app. */
export function ContactLink({ label, value }: { label: string; value: string }) {
  const { c } = useTheme();
  const url = contactUrl(value);
  if (!url) return null;
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`${label}: ${value}`}
      onPress={() => Linking.openURL(url).catch(() => {})}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 36 }}>
      <Icon name={value.includes('@') ? 'mail' : 'phone'} size={16} color={c.accent} />
      <Text color={c.accent}>
        {label} · {value}
      </Text>
    </Pressable>
  );
}

export function ActionRow({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>{children}</View>;
}

export function NotFound() {
  const t = useT();
  return <EmptyState icon="user-x" tint="students" title={t('people.notFound.title')} body={t('people.notFound.body')} />;
}

export { Loading };

/** Billed / paid / owed for a student or paying group. */
export function BalanceSection({ balance }: { balance: { billedCents: number; paidCents: number; balanceCents: number } }) {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { currency } = useSettings();
  const owed = balance.balanceCents;
  return (
    <Section title={t('people.balance.title')} icon="credit-card" tint="money">
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.md }}>
        <Text color={c.muted} tabular style={{ flex: 1 }}>
          {t('people.balance.line', { billed: f.money(balance.billedCents, currency), paid: f.money(balance.paidCents, currency) })}
        </Text>
        <Text variant="bodyStrong" tabular color={owed > 0 ? c.warning : c.success}>
          {owed > 0 ? t('people.balance.owed', { amount: f.money(owed, currency) }) : owed < 0 ? t('people.balance.credit', { amount: f.money(-owed, currency) }) : t('people.balance.settled')}
        </Text>
      </View>
    </Section>
  );
}
