import { useEffect } from 'react';

import { query, remove, save, transaction } from '@/db/db';
import { DEFAULT_SETTINGS, setSetting, useSettings } from '@/db/settings';
import { earnedIn } from '@/domain/charges';
import { today } from '@/domain/dates';
import { duePaydays, isPaydayId, PAYDAY_AUTO, PAYDAY_RESET, paydayId, startingSince } from '@/domain/payday';

import { loadLedger } from './balance';

/** Dates of the paydays among `payments`. */
export const paydayDates = (payments: { id: string; date: string }[]) => payments.filter((p) => isPaydayId(p.id)).map((p) => p.date);

/**
 * Payday mode: records every payday that has come (since payday mode started) as received. The row is
 * "auto" (`PAYDAY_AUTO`, amount 0): its amount is derived live from the period's charges, so it never
 * freezes a total that a device with unsynced lessons computed. Idempotent and device-safe: the payment id
 * is the payday date, and a payday that was undone (tombstoned row) is never recorded again.
 */
export async function settlePaydays(): Promise<void> {
  const saved = Object.fromEntries((await query<{ id: string; value: string }>("SELECT id, value FROM settings WHERE deleted = 0 AND id IN ('payMode', 'paydayDay', 'paydaySince')")).map((r) => [r.id, JSON.parse(r.value)]));
  const { payMode, paydayDay, paydaySince } = { ...DEFAULT_SETTINGS, ...saved };
  if (payMode === 'payday' && !('paydayDay' in saved)) return; // the teacher hasn't picked a day yet: record nothing
  if (payMode !== 'payday') {
    if (paydaySince) await setSetting('paydaySince', null); // next time payday mode starts afresh, never back-filling
    return;
  }
  const now = today();
  const since = paydaySince ?? startingSince(paydayDay, now);
  if (!paydaySince) await setSetting('paydaySince', since);
  // incl. undone (undo sticks); rows dropped by a schedule change don't count
  const known = await query<{ id: string; date: string; deleted: number }>("SELECT id, date, deleted FROM payments WHERE id LIKE 'payday:%' AND method != ?", [PAYDAY_RESET]);
  const ledger = await loadLedger(paydayDay);
  const due = duePaydays(paydayDay, since, now, paydayDates(known), paydayDates(known.filter((p) => !p.deleted)), (r) => earnedIn(ledger.lessons, ledger.charges, r));
  if (!due.length) return;
  await transaction(async () => {
    for (const p of due) await save('payments', { id: paydayId(p.date), student_id: null, group_id: null, date: p.date, amount_cents: 0, method: PAYDAY_AUTO, note: '' });
  });
}

/**
 * Change payday settings. Unconfirmed auto paydays belong to the old schedule (their dates set period
 * boundaries), so they are dropped — marked PAYDAY_RESET so the drop syncs without counting as an undo —
 * while confirmed ones stay; then the new schedule is settled.
 */
export async function setPayday(patch: { payMode?: 'per_account' | 'payday'; paydayDay?: number }): Promise<void> {
  await transaction(async () => {
    if (patch.payMode !== undefined) await setSetting('payMode', patch.payMode);
    if (patch.paydayDay !== undefined) await setSetting('paydayDay', patch.paydayDay);
    await setSetting('paydaySince', null);
    for (const { id } of await query<{ id: string }>('SELECT id FROM payments WHERE deleted = 0 AND method = ?', [PAYDAY_AUTO])) {
      await save('payments', { id, method: PAYDAY_RESET });
      await remove('payments', id);
    }
  });
  await settlePaydays();
}

/** Settles paydays when the app starts, becomes visible again, or the payday settings change. */
export function usePaydays(enabled: boolean) {
  const { payMode, paydayDay } = useSettings();
  useEffect(() => {
    if (!enabled) return;
    const run = () => void settlePaydays().catch((e) => console.warn('payday: settle failed', e));
    run();
    const onVisible = () => document.visibilityState === 'visible' && run();
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [enabled, payMode, paydayDay]);
}
