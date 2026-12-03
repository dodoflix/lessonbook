import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { newId, remove, save } from "@/db/db";
import { useSettings } from "@/db/settings";
import { type Account, accountKey, summarize } from "@/domain/charges";
import { addDays, fromISODate, toISODate, today } from "@/domain/dates";
import { isPaydayId } from "@/domain/payday";
import { useFormat } from "@/domain/format";
import { parseMoney } from "@/domain/money";
import { accountInfo, useLedger } from "@/features/money/balance";
import { METHODS, methodLabel } from "@/features/money/report";
import { useT } from "@/i18n";
import { compareNames } from "@/i18n/search";
import { Avatar, Button, Chip, Field, Icon, Select, Sheet, Text } from "@/ui/kit";
import { space, useTheme } from "@/ui/theme";

const close = () =>
  router.canGoBack() ? router.back() : router.replace("/money");
const plain = (cents: number) =>
  cents % 100 ? (cents / 100).toFixed(2) : String(cents / 100);
const validDate = (s: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(s) && toISODate(fromISODate(s)) === s;

interface Draft {
  account?: Account;
  amount?: string;
  date?: string;
  method?: string;
  note?: string;
}

/** Record a payment (`?studentId=` / `?groupId=`, amount prefilled with what is owed) or edit one (`?id=`). */
export default function PaymentSheet() {
  const t = useT();
  const f = useFormat();
  const { c } = useTheme();
  const { currency } = useSettings();
  const params = useLocalSearchParams<{
    id?: string;
    studentId?: string;
    groupId?: string;
  }>();
  const ledger = useLedger();
  const [draft, setDraft] = useState<Draft>({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [noteOpen, setNoteOpen] = useState(false);
  const [draftId] = useState(newId); // one id per sheet: a repeated save upserts instead of duplicating

  const title = t(
    params.id && isPaydayId(params.id)
      ? "money.payday.editTitle"
      : params.id
        ? "money.payment.editTitle"
        : "money.payment.newTitle",
  );
  if (!ledger) return null; // the sheet appears once, fully formed

  const existing = params.id
    ? ledger.payments.find((p) => p.id === params.id)
    : undefined;
  const fromParams: Account | undefined = params.studentId
    ? { studentId: params.studentId }
    : params.groupId
      ? { groupId: params.groupId }
      : undefined;
  const payday = !!existing && !existing.student_id && !existing.group_id; // a payday payment has no payer account
  const account: Account | undefined =
    draft.account ??
    (existing
      ? payday
        ? undefined
        : existing.student_id
          ? { studentId: existing.student_id }
          : { groupId: existing.group_id! }
      : fromParams);

  const balances = new Map(
    summarize(ledger.lessons, ledger.charges, ledger.payments, {
      from: "",
      to: "",
    }).accounts.map((a) => [accountKey(a.account), a.balanceCents]),
  );
  const owed = account
    ? Math.max(0, balances.get(accountKey(account)) ?? 0)
    : 0;
  const defaultAmount = existing
    ? plain(existing.amount_cents)
    : owed > 0
      ? plain(owed)
      : "";

  const amount = draft.amount ?? defaultAmount;
  const date = draft.date ?? existing?.date ?? today();
  const method = draft.method ?? existing?.method ?? "";
  const note = draft.note ?? existing?.note ?? "";
  const cents = parseMoney(amount);
  const amountOk = cents !== null && cents > 0;
  const dateOk = validDate(date);
  const set = (d: Draft) => setDraft((prev) => ({ ...prev, ...d }));

  const accounts = [
    ...[...ledger.students.values()]
      .filter((s) => !s.archived)
      .map((s) => ({
        account: { studentId: s.id } as Account,
        name: s.name,
        avatar: (
          <Avatar
            name={s.name}
            avatar={s.avatar}
            seed={s.id}
            color={s.color}
            size={36}
          />
        ),
      })),
    ...[...ledger.groups.values()]
      .filter((g) => !g.archived)
      .map((g) => ({
        account: { groupId: g.id } as Account,
        name: g.name,
        avatar: <Avatar name={g.name} color={g.color} size={36} group />,
      })),
  ]
    .sort(
      (a, b) =>
        (balances.get(accountKey(b.account)) ?? 0) -
          (balances.get(accountKey(a.account)) ?? 0) ||
        compareNames(a.name, b.name),
    )
    .map((a) => {
      const owedCents = balances.get(accountKey(a.account)) ?? 0;
      return {
        account: a.account,
        value: accountKey(a.account),
        label: a.name,
        subtitle: owedCents > 0 ? f.money(owedCents, currency) : undefined,
        leading: a.avatar,
      };
    });

  const info = account ? accountInfo(ledger, account) : undefined;
  const pick = !existing && !fromParams;

  const onSave = async () => {
    if (busy || (!account && !payday) || !amountOk) return; // guards double tap / Ctrl+Enter repeat → duplicate payment
    setBusy(true);
    try {
      await save("payments", {
        id: existing?.id ?? draftId,
        student_id: account?.studentId ?? null,
        group_id: account?.groupId ?? null,
        date,
        amount_cents: cents,
        method: payday ? "payday" : method, // saving an auto payday confirms it: the amount is now fixed
        note: note.trim(),
      });
      close();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      title={title}
      onClose={close}
      primary={{
        label: t("common.actions.save"),
        onPress: onSave,
        loading: busy,
        disabled: (!account && !payday) || !amountOk || !dateOk,
      }}
    >
      {pick ? (
        accounts.length ? (
          <Select
            label={t("money.payment.who")}
            value={account ? accountKey(account) : null}
            options={accounts}
            onChange={(k) =>
              set({ account: accounts.find((a) => a.value === k)!.account })
            }
          />
        ) : (
          <Text color={c.muted}>{t("money.payment.noAccounts")}</Text>
        )
      ) : payday ? (
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
        >
          <Icon name="calendar" size={22} color={c.accent} />
          <Text variant="bodyStrong">{t("money.payday.title")}</Text>
        </View>
      ) : info ? (
        <View
          style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
        >
          <Avatar
            name={info.name}
            avatar={info.avatar}
            seed={info.id}
            color={info.color}
            group={info.isGroup}
          />
          <Text variant="bodyStrong">{info.name}</Text>
        </View>
      ) : null}

      <Field
        label={t("money.payment.amount", { currency })}
        value={amount}
        onChangeText={(v) => set({ amount: v })}
        keyboardType="decimal-pad"
        inputMode="decimal"
        error={
          amount.trim() && !amountOk
            ? t("money.payment.amountError")
            : undefined
        }
      />

      <View style={{ gap: space.sm }}>
        <Field
          accessibilityLabel={t("money.payment.date")}
          value={date}
          onChangeText={(v) => set({ date: v })}
          placeholder={t("money.payment.dateHint")}
          error={!dateOk ? t("money.payment.dateError") : undefined}
          autoCapitalize="none"
        />
        <View style={{ flexDirection: "row", gap: space.sm }}>
          <Chip
            label={t("common.days.today")}
            selected={date === today()}
            onPress={() => set({ date: today() })}
          />
          <Chip
            label={t("common.days.yesterday")}
            selected={date === addDays(today(), -1)}
            onPress={() => set({ date: addDays(today(), -1) })}
          />
        </View>
      </View>

      {payday ? null : (
      <View style={{ gap: space.sm }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          {METHODS.map((m) => (
            <Chip
              key={m}
              label={methodLabel(m)}
              selected={method === m}
              onPress={() => set({ method: method === m ? "" : m })}
            />
          ))}
        </View>
      </View>
      )}

      {noteOpen || note ? (
        <Field
          placeholder={t("money.payment.note")}
          accessibilityLabel={t("money.payment.note")}
          value={note}
          onChangeText={(v) => set({ note: v })}
          autoFocus={noteOpen && !note}
        />
      ) : (
        <Button
          kind="ghost"
          icon="plus"
          label={t("money.payment.addNote")}
          onPress={() => setNoteOpen(true)}
          style={{ alignSelf: "flex-start" }}
        />
      )}

      {existing ? (
        <Button
          kind="danger"
          icon="trash-2"
          label={t(
            confirmDelete
              ? payday
                ? "money.payday.undoConfirm"
                : "money.payment.deleteConfirm"
              : payday
                ? "money.payday.undo"
                : "money.payment.delete",
          )}
          onPress={async () => {
            if (!confirmDelete) return setConfirmDelete(true);
            await remove("payments", existing.id);
            close();
          }}
        />
      ) : null}
    </Sheet>
  );
}
