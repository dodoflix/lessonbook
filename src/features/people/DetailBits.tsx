import { useSettings } from '@/db/settings';
import { useFormat } from '@/domain/format';
import { useT } from '@/i18n';
import { EmptyState, Text } from '@/ui/kit';

export function NotFound() {
  const t = useT();
  return <EmptyState icon="user-x" tint="students" title={t('people.notFound.title')} />;
}

/** Owes / credit / settled for a student or paying group, under the name; hidden until there is any billing. */
export function BalanceLine({ balance }: { balance?: { billedCents: number; paidCents: number; balanceCents: number } | null }) {
  const t = useT();
  const f = useFormat();
  const { currency } = useSettings();
  if (!balance || !(balance.billedCents || balance.paidCents)) return null;
  const owed = balance.balanceCents;
  return (
    <>
      <Text variant="bodyStrong" tabular tone={owed > 0 ? 'warning' : 'success'}>
        {owed > 0 ? t('people.balance.owed', { amount: f.money(owed, currency) }) : owed < 0 ? t('people.balance.credit', { amount: f.money(-owed, currency) }) : t('people.balance.settled')}
      </Text>
      <Text variant="small" tone="muted" tabular>
        {t('people.balance.line', { billed: f.money(balance.billedCents, currency), paid: f.money(balance.paidCents, currency) })}
      </Text>
    </>
  );
}
