import { useEffect } from 'react';
import { AppState } from 'react-native';

import { query, remove, save, transaction } from '@/db/db';
import { DEFAULT_SETTINGS, setSetting, useSettings } from '@/db/settings';
import type { Range } from '@/domain/charges';
import { today } from '@/domain/dates';
import { duePaydays, isPaydayId, paydayId, startingSince } from '@/domain/payday';

import { type Ledger, loadLedger } from './balance';

/** Earned (all accounts) by lessons dated within `range`. */
export const earnedIn = (ledger: Pick<Ledger, 'lessons' | 'charges'>, range: Range) =>
  ledger.lessons.reduce((sum, l) => (l.date >= range.from && l.date <= range.to ? sum + ledger.charges[l.id].reduce((s, c) => s + c.cents, 0) : sum), 0);

/** Dates of the paydays among `payments`. */
export const paydayDates = (payments: { id: string; date: string }[]) => payments.filter((p) => isPaydayId(p.id)).map((p) => p.date);

/**
 * Payday mode: records every payday that has come (since payday mode started) as received, with the
 * earnings of its period. Idempotent and device-safe: the payment id is the payday date, and a payday that
 * was undone (tombstoned row) is never recorded again.
 */
export async function settlePaydays(): Promise<void> {
  const saved = Object.fromEntries((await query<{ id: string; value: string }>("SELECT id, value FROM settings WHERE deleted = 0 AND id IN ('payMode', 'paydayDay', 'paydaySince')")).map((r) => [r.id, JSON.parse(r.value)]));
  const { payMode, paydayDay, paydaySince } = { ...DEFAULT_SETTINGS, ...saved };
  if (payMode !== 'payday') {
    if (paydaySince) await setSetting('paydaySince', null); // next time payday mode starts afresh, never back-filling
    return;
  }
  const now = today();
  const since = paydaySince ?? startingSince(paydayDay, now);
  if (!paydaySince) await setSetting('paydaySince', since);
  const known = await query<{ id: string; date: string; deleted: number }>("SELECT id, date, deleted FROM payments WHERE id LIKE 'payday:%'"); // incl. undone
  const ledger = await loadLedger();
  const due = duePaydays(paydayDay, since, now, paydayDates(known), paydayDates(known.filter((p) => !p.deleted)), (r) => earnedIn(ledger, r));
  if (!due.length) return;
  await transaction(async () => {
    for (const p of due) await save('payments', { id: paydayId(p.date), student_id: null, group_id: null, date: p.date, amount_cents: p.cents, method: 'payday', note: '' });
  });
}

/** Moves payday to another day of the month: recent paydays are dropped and settled again on the new schedule. */
export async function changePaydayDay(day: number): Promise<void> {
  const stale = await query<{ id: string }>("SELECT id FROM payments WHERE deleted = 0 AND id LIKE 'payday:%' AND date > ?", [startingSince(day, today())]);
  await transaction(async () => {
    for (const p of stale) await remove('payments', p.id);
    await setSetting('paydayDay', day);
    await setSetting('paydaySince', null);
  });
}

/** Settles paydays when the app starts, returns to the foreground, or the payday settings change. */
export function usePaydays(enabled: boolean) {
  const { payMode, paydayDay } = useSettings();
  useEffect(() => {
    if (!enabled) return;
    const run = () => void settlePaydays().catch((e) => console.warn('payday: settle failed', e));
    run();
    const sub = AppState.addEventListener('change', (s) => s === 'active' && run());
    return () => sub.remove();
  }, [enabled, payMode, paydayDay]);
}
