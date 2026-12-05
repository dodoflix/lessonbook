import { useFirst } from '@/db/db';
import { useT } from '@/i18n';
import { confirm } from '@/ui/kit';

/**
 * Billing settings apply at once, so with lessons or payments on record each switch asks first and says what changes.
 * `ask` resolves true when the change may go ahead (always, until the history query answered).
 */
export function useBillingChange() {
  const t = useT();
  const row = useFirst<{ n: number }>('SELECT (SELECT COUNT(*) FROM lessons WHERE deleted = 0) + (SELECT COUNT(*) FROM payments WHERE deleted = 0) AS n');
  const history = row === undefined ? undefined : !!row?.n;
  const ask = async (title: string, body: string) => !history || confirm({ title, body, confirmLabel: t('money.billing.change') });
  return { ask };
}
