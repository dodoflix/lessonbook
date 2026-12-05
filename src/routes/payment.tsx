import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { newId, remove, save } from '@/db/db';
import { useSettings } from '@/db/settings';
import { type Account, accountKey, summarize } from '@/domain/charges';
import { addDays, today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { parseMoney } from '@/domain/money';
import { isPaydayId } from '@/domain/payday';
import { typedAmount } from '@/features/money/amount';
import { accountInfo, isPayable, useLedger } from '@/features/money/balance';
import { METHODS, methodLabel } from '@/features/money/report';
import { LockedState } from '@/features/privacy/Lock';
import { useEarningsLock } from '@/features/privacy/lock';
import { useT } from '@/i18n';
import { compareNames } from '@/i18n/search';
import { closeModal } from '@/nav';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { Avatar, Button, celebrate, Chip, closeSheet, DateField, Field, Icon, Row, Select, Sheet, Stack, Text } from '@/ui/kit';

interface Draft {
  account?: Account;
  amount?: string;
  date?: string;
  method?: string;
  note?: string;
}

/** Record a payment (`?studentId=` / `?groupId=`, amount prefilled with what is owed) or edit one (`?id=`). */
export function Payment() {
  const t = useT();
  const f = useFormat();
  const { currency } = useSettings();
  const [params] = useSearchParams();
  const id = params.get('id');
  const studentId = params.get('studentId');
  const groupId = params.get('groupId');
  const ledger = useLedger();
  const { locked } = useEarningsLock();
  const [draft, setDraft] = useState<Draft>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [draftId] = useState(newId); // one id per sheet: a repeated save upserts instead of duplicating

  const title = t(id && isPaydayId(id) ? 'money.payday.editTitle' : id ? 'money.payment.editTitle' : 'money.payment.newTitle');
  if (!ledger) return null; // the sheet appears once, fully formed
  if (locked)
    return (
      <Sheet title={title} section="money" onClose={closeModal}>
        <LockedState />
      </Sheet>
    );

  const existing = id ? ledger.payments.find((p) => p.id === id) : undefined;
  const fromParams: Account | undefined = studentId ? { studentId } : groupId ? { groupId } : undefined;
  const payday = !!existing && !existing.student_id && !existing.group_id; // a payday payment has no payer account
  const account: Account | undefined = draft.account ?? (existing ? (payday ? undefined : existing.student_id ? { studentId: existing.student_id } : { groupId: existing.group_id! }) : fromParams);

  const balances = new Map(summarize(ledger.lessons, ledger.charges, ledger.payments, { from: '', to: '' }).accounts.map((a) => [accountKey(a.account), a.balanceCents]));
  const owed = account ? Math.max(0, balances.get(accountKey(account)) ?? 0) : 0;
  const defaultAmount = existing ? typedAmount(existing.amount_cents) : owed > 0 ? typedAmount(owed) : '';

  const amount = draft.amount ?? defaultAmount;
  const date = draft.date ?? existing?.date ?? today();
  const method = draft.method ?? existing?.method ?? '';
  const note = draft.note ?? existing?.note ?? '';
  const cents = parseMoney(amount);
  const amountOk = cents !== null && cents > 0;
  const set = (d: Draft) => setDraft((prev) => ({ ...prev, ...d }));

  const accounts = [
    ...[...ledger.students.values()].filter((s) => isPayable(s, balances.get(accountKey({ studentId: s.id })) ?? 0)).map((s) => ({ account: { studentId: s.id } as Account, name: s.name, archived: !!s.archived, avatar: <Avatar name={s.name} avatar={s.avatar} seed={s.id} color={s.color} size={36} /> })),
    ...[...ledger.groups.values()].filter((g) => isPayable(g, balances.get(accountKey({ groupId: g.id })) ?? 0)).map((g) => ({ account: { groupId: g.id } as Account, name: g.name, archived: !!g.archived, avatar: <OwnerAvatar name={g.name} seed={g.id} color={g.color} size={36} group /> })),
  ]
    .sort((a, b) => (balances.get(accountKey(b.account)) ?? 0) - (balances.get(accountKey(a.account)) ?? 0) || compareNames(a.name, b.name))
    .map((a) => {
      const owedCents = balances.get(accountKey(a.account)) ?? 0;
      return { account: a.account, value: accountKey(a.account), label: a.name, subtitle: [owedCents > 0 && f.money(owedCents, currency), a.archived && t('people.archived')].filter(Boolean).join(' · ') || undefined, leading: a.avatar };
    });

  const info = account ? accountInfo(ledger, account) : undefined;
  const pick = !existing && !fromParams;

  const onSave = async () => {
    if (busy || (!account && !payday) || !amountOk) return; // guards double tap / Ctrl+Enter repeat → duplicate payment
    setBusy(true);
    try {
      await save('payments', {
        id: existing?.id ?? draftId,
        student_id: account?.studentId ?? null,
        group_id: account?.groupId ?? null,
        date,
        amount_cents: cents,
        method: payday ? 'payday' : method, // saving an auto payday confirms it: the amount is now fixed
        note: note.trim(),
      });
      if (!existing && info) celebrate({ kind: 'payment', name: info.name, amountCents: cents! });
      closeSheet();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet title={title} section="money" onClose={closeModal} primary={{ label: t('common.actions.save'), onPress: onSave, loading: busy, disabled: (!account && !payday) || !amountOk }}>
      <Stack gap="lg">
        <Field
          label={t('money.payment.amount', { currency })}
          value={amount}
          onChangeText={(v) => set({ amount: v })}
          inputMode="decimal"
          autoFocus
          error={amount.trim() && !amountOk ? t('money.payment.amountError') : undefined}
        />

        {pick ? (
          accounts.length ? (
            <Select label={t('money.payment.who')} value={account ? accountKey(account) : null} options={accounts} onChange={(k) => set({ account: accounts.find((a) => a.value === k)!.account })} />
          ) : (
            <Text tone="muted">{t('money.payment.noAccounts')}</Text>
          )
        ) : payday ? (
          <Row gap="md">
            <Icon name="calendar" size={22} tone="accent" />
            <Text variant="bodyStrong">{t('money.payday.title')}</Text>
          </Row>
        ) : info ? (
          <Row gap="md">
            <OwnerAvatar name={info.name} avatar={info.avatar} seed={info.id} color={info.color} group={info.isGroup} />
            <Text variant="bodyStrong">{info.name}</Text>
          </Row>
        ) : null}

        <Stack gap="sm">
          <DateField aria-label={t('money.payment.date')} value={date} onChange={(v) => set({ date: v })} />
          <Row wrap>
            <Chip label={t('common.days.today')} selected={date === today()} onClick={() => set({ date: today() })} />
            <Chip label={t('common.days.yesterday')} selected={date === addDays(today(), -1)} onClick={() => set({ date: addDays(today(), -1) })} />
          </Row>
        </Stack>

        {payday ? null : (
          <Row wrap>
            {METHODS.map((m) => (
              <Chip key={m} label={methodLabel(m)} selected={method === m} onClick={() => set({ method: method === m ? '' : m })} />
            ))}
          </Row>
        )}

        {noteOpen || note ? (
          <Field placeholder={t('money.payment.note')} aria-label={t('money.payment.note')} value={note} onChangeText={(v) => set({ note: v })} autoFocus={noteOpen && !note} />
        ) : (
          <Row>
            <Button kind="ghost" icon="plus" label={t('money.payment.addNote')} onClick={() => setNoteOpen(true)} />
          </Row>
        )}

        {existing ? (
          <Button
            kind="danger"
            icon="trash-2"
            label={t(confirmDelete ? (payday ? 'money.payday.undoConfirm' : 'money.payment.deleteConfirm') : payday ? 'money.payday.undo' : 'money.payment.delete')}
            onClick={async () => {
              if (!confirmDelete) return setConfirmDelete(true);
              await remove('payments', existing.id);
              closeSheet();
            }}
          />
        ) : null}
      </Stack>
    </Sheet>
  );
}
