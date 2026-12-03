import { type Href, router } from "expo-router";
import { type ReactNode, useState } from "react";
import { View } from "react-native";

import { type Account, accountKey } from "@/domain/charges";
import { today } from "@/domain/dates";
import { isPaydayId, openPeriod } from "@/domain/payday";
import { summarize } from "@/domain/charges";
import { useFormat } from "@/domain/format";
import { useSettings } from "@/db/settings";
import { accountInfo, useLedger } from "@/features/money/balance";
import { earnedIn, paydayDates } from "@/features/money/payday";
import {
  type Period,
  buckets,
  periodLabel,
  rangeOf,
  shift,
} from "@/features/money/periods";
import {
  methodLabel,
  lessonsCsv,
  paymentsCsv,
  statementHtml,
} from "@/features/money/report";
import { printHtml, shareCsv } from "@/features/money/share";
import { useT } from "@/i18n";
import {
  Avatar,
  Button,
  Capped,
  Card,
  Divider,
  EmptyState,
  Icon,
  IconButton,
  ListRow,
  Loading,
  Money,
  Screen,
  Section,
  Segmented,
  Text,
} from "@/ui/kit";
import { radius, space, useTheme } from "@/ui/theme";

const BAR_AREA = 88;

const detailHref = (a: Account) =>
  (a.studentId
    ? `/students/${a.studentId}`
    : `/students/group/${a.groupId}`) as Href;
const payHref = (a: Account) =>
  ({
    pathname: "/payment",
    params: a.studentId ? { studentId: a.studentId } : { groupId: a.groupId },
  }) as Href;

export default function Earnings() {
  const t = useT();
  const f = useFormat();
  const { c, sections } = useTheme();
  const { currency, teacherName, payMode, paydayDay } = useSettings();
  const ledger = useLedger();
  const [period, setPeriod] = useState<Period>("month");
  const [anchor, setAnchor] = useState(today);

  if (!ledger)
    return (
      <Screen title={t("common.tabs.earnings")} section="money">
        <Loading />
      </Screen>
    );
  if (!ledger.lessons.length && !ledger.payments.length) {
    return (
      <Screen title={t("common.tabs.earnings")} section="money">
        <EmptyState
          icon="bar-chart-2"
          tint="money"
          title={t("money.empty.title")}
          body={t("money.empty.body")}
          action={
            <Button
              kind="primary"
              label={t("money.empty.action")}
              onPress={() => router.push("/log")}
            />
          }
        />
      </Screen>
    );
  }

  const range = rangeOf(period, anchor);
  const label = periodLabel(period, anchor, f);
  const periodName = t(`money.period.${period}`).toLowerCase();
  const summary = summarize(
    ledger.lessons,
    ledger.charges,
    ledger.payments,
    range,
  );
  const named = summary.accounts.map((a) => ({
    ...a,
    ...accountInfo(ledger, a.account),
  }));
  const owing = named
    .filter((a) => a.balanceCents > 0)
    .sort((a, b) => b.balanceCents - a.balanceCents);
  const active = named
    .filter((a) => a.billedCents || a.receivedCents)
    .sort((a, b) => b.billedCents - a.billedCents);
  const payments = ledger.payments.filter(
    (p) => p.date >= range.from && p.date <= range.to,
  );
  const paydayMode = payMode === "payday";
  const open = openPeriod(paydayDay, today(), paydayDates(ledger.payments));
  const soFar = earnedIn(ledger, { from: open.from, to: today() });
  const paydays = ledger.payments.filter((p) => isPaydayId(p.id));

  const bars = buckets(period, range, f).map((b) => ({
    ...b,
    cents: ledger.lessons.reduce(
      (sum, l) =>
        l.date >= b.from && l.date <= b.to
          ? sum + ledger.charges[l.id].reduce((s, x) => s + x.cents, 0)
          : sum,
      0,
    ),
  }));
  const top = Math.max(1, ...bars.map((b) => b.cents));

  const statement = (a: Account) =>
    printHtml(statementHtml(ledger, a, range, { teacherName, currency }));
  const accountLine = (
    a: (typeof named)[number],
    trailing: ReactNode,
    subtitle?: string,
  ) => (
    <View
      key={accountKey(a.account)}
      style={{ flexDirection: "row", alignItems: "center" }}
    >
      <View style={{ flex: 1, minWidth: 0 }}>
        <ListRow
          title={a.name}
          subtitle={subtitle}
          leading={
            <Avatar
              name={a.name}
              avatar={a.avatar}
              seed={a.id}
              color={a.color}
              group={a.isGroup}
            />
          }
          trailing={trailing}
          onPress={() => router.push(detailHref(a.account))}
        />
      </View>
      <IconButton
        icon="file-text"
        label={t("money.statement.action", { name: a.name })}
        onPress={() => statement(a.account)}
      />
    </View>
  );

  const ledgerRow = (name: string, value: React.ReactNode, hint?: string) => (
    <View
      key={name}
      style={{
        flexDirection: "row",
        alignItems: "baseline",
        justifyContent: "space-between",
        paddingVertical: space.sm,
      }}
    >
      <Text color={c.muted}>
        {name}
        {hint ? (
          <Text variant="small" color={c.faint}>{`  ${hint}`}</Text>
        ) : null}
      </Text>
      {value}
    </View>
  );

  return (
    <Screen title={t("common.tabs.earnings")} section="money">
      {paydayMode ? (
        <Card
          style={{
            marginTop: space.md,
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
          }}
        >
          <Icon name="calendar" size={22} color={c.accent} />
          <View style={{ flex: 1 }}>
            <Text color={c.muted}>
              {t("money.payday.next", { date: f.date(open.to) })}
            </Text>
            <Text variant="heading" tabular>
              {t("money.payday.soFar", { amount: f.money(soFar, currency) })}
            </Text>
          </View>
        </Card>
      ) : null}
      <View style={{ gap: space.md, marginTop: space.md }}>
        <Segmented
          value={period}
          options={(["week", "month", "year"] as const).map((p) => ({
            value: p,
            label: t(`money.period.${p}`),
          }))}
          onChange={(p) => {
            setPeriod(p);
            setAnchor(today());
          }}
        />
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <IconButton
            icon="chevron-left"
            label={t("money.nav.prev", { period: periodName })}
            onPress={() => setAnchor(shift(period, anchor, -1))}
          />
          <Text variant="heading" accessibilityRole="header" tabular>
            {label}
          </Text>
          <IconButton
            icon="chevron-right"
            label={t("money.nav.next", { period: periodName })}
            onPress={() => setAnchor(shift(period, anchor, 1))}
          />
        </View>
      </View>

      <Card style={{ marginTop: space.lg }}>
        {ledgerRow(
          t("money.summary.earned"),
          <Money
            cents={summary.billedCents}
            currency={currency}
            variant="bodyStrong"
            tabular
          />,
        )}
        <Divider />
        {ledgerRow(
          t("money.summary.received"),
          <Money
            cents={summary.receivedCents}
            currency={currency}
            variant="bodyStrong"
            tabular
          />,
        )}
        <Divider />
        {paydayMode ? null : (
          <>
            {ledgerRow(
              t("money.summary.outstanding"),
              <Money
                cents={summary.outstandingCents}
                currency={currency}
                variant="bodyStrong"
                tabular
                color={summary.outstandingCents ? c.warning : undefined}
              />,
              t("money.summary.outstandingHint"),
            )}
            <Divider />
          </>
        )}
        {ledgerRow(
          t("money.summary.hours"),
          <Text variant="bodyStrong" tabular>
            {f.duration(summary.minutes)} ·{" "}
            {t("money.summary.lessons", { count: summary.lessons })}
          </Text>,
        )}
      </Card>

      <Card style={{ marginTop: space.lg }}>
        {summary.billedCents > 0 ? (
          <View
            style={{
              flexDirection: "row",
              gap: period === "month" ? space.md : space.sm,
              alignItems: "flex-end",
            }}
          >
            {bars.map((b) => (
              <View
                key={b.from}
                accessible
                accessibilityLabel={t("money.chart.bar", {
                  label: b.label,
                  amount: f.money(b.cents, currency),
                })}
                style={{ flex: 1, alignItems: "center", gap: space.xs }}
              >
                <View
                  style={{
                    height: BAR_AREA,
                    justifyContent: "flex-end",
                    width: "100%",
                  }}
                >
                  <View
                    style={{
                      height: Math.max(2, (b.cents / top) * BAR_AREA),
                      borderRadius: radius.md,
                      backgroundColor: b.cents
                        ? sections.money.solid
                        : c.border,
                    }}
                  />
                </View>
                <Text variant="caption" color={c.muted}>
                  {b.label}
                </Text>
              </View>
            ))}
          </View>
        ) : (
          <Text color={c.muted}>
            {t("money.chart.empty", { period: label })}
          </Text>
        )}
      </Card>

      {paydayMode ? null : (
      <Section title={t("money.owes.title")} icon="alert-circle" tint="money">
        {owing.length ? (
          <Capped items={owing} limit={5}>
            {(shown) =>
              shown.map((a) => (
                <View
                  key={accountKey(a.account)}
                  style={{ paddingBottom: space.sm }}
                >
                  {accountLine(
                    a,
                    <Money
                      cents={a.balanceCents}
                      currency={currency}
                      variant="bodyStrong"
                      tabular
                    />,
                  )}
                  <View style={{ paddingLeft: space.lg + 36 + space.md }}>
                    <Button
                      label={t("money.owes.record")}
                      icon="plus"
                      onPress={() => router.push(payHref(a.account))}
                      style={{ alignSelf: "flex-start" }}
                    />
                  </View>
                </View>
              ))
            }
          </Capped>
        ) : (
          <Text color={c.muted}>{t("money.owes.none")}</Text>
        )}
      </Section>
      )}

      {active.length ? (
        <Section title={t("money.breakdown.title")} icon="users" tint="money">
          <Capped items={active} limit={5}>
            {(shown) =>
              shown.map((a) =>
                accountLine(
                  a,
                  <View style={{ alignItems: "flex-end" }}>
                    <Money
                      cents={a.billedCents}
                      currency={currency}
                      variant="bodyStrong"
                      tabular
                    />
                    {a.receivedCents ? (
                      <Text variant="small" color={c.muted} tabular>
                        {t("money.breakdown.received", {
                          amount: f.money(a.receivedCents, currency),
                        })}
                      </Text>
                    ) : null}
                  </View>,
                  `${t("money.summary.lessons", { count: a.lessons })} · ${f.duration(a.minutes)}`,
                ),
              )
            }
          </Capped>
        </Section>
      ) : null}

      {!paydayMode && payments.length ? (
        <Section
          title={t("money.payments.title")}
          icon="credit-card"
          tint="money"
        >
          <Capped items={payments} limit={6}>
            {(shown) =>
              shown.map((p) => {
                const payer = p.student_id || p.group_id;
                const info = accountInfo(
                  ledger,
                  p.student_id
                    ? { studentId: p.student_id }
                    : { groupId: p.group_id! },
                );
                return (
                  <ListRow
                    key={p.id}
                    title={payer ? info.name : t("money.payday.title")}
                    subtitle={[
                      f.date(p.date),
                      p.method && methodLabel(p.method),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    leading={
                      payer ? (
                        <Avatar
                          name={info.name}
                          avatar={info.avatar}
                          seed={info.id}
                          color={info.color}
                          group={info.isGroup}
                        />
                      ) : (
                        <Icon name="calendar" size={22} color={c.accent} />
                      )
                    }
                    trailing={
                      <Money
                        cents={p.amount_cents}
                        currency={currency}
                        variant="bodyStrong"
                        tabular
                        color={c.success}
                      />
                    }
                    onPress={() =>
                      router.push({
                        pathname: "/payment",
                        params: { id: p.id },
                      })
                    }
                  />
                );
              })
            }
          </Capped>
        </Section>
      ) : null}

      {paydayMode ? (
        <Section title={t("money.payday.list")} icon="calendar" tint="money">
          {paydays.length ? (
            <Capped items={paydays} limit={6}>
              {(shown) =>
                shown.map((p) => (
                  <ListRow
                    key={p.id}
                    title={f.date(p.date, "long")}
                    subtitle={t("money.payday.received")}
                    leading={
                      <Icon name="check-circle" size={22} color={c.success} />
                    }
                    trailing={
                      <Money
                        cents={p.amount_cents}
                        currency={currency}
                        variant="bodyStrong"
                        tabular
                        color={c.success}
                      />
                    }
                    onPress={() =>
                      router.push({
                        pathname: "/payment",
                        params: { id: p.id },
                      })
                    }
                  />
                ))
              }
            </Capped>
          ) : (
            <Text color={c.muted}>{t("money.payday.none")}</Text>
          )}
        </Section>
      ) : null}

      <Section title={t("money.export.title")} icon="download" tint="money">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
          <Button
            icon="download"
            label={t("money.export.lessonsCsv")}
            onPress={() =>
              shareCsv(
                `${t("money.export.lessonsFile")}-${range.from}_${range.to}.csv`,
                lessonsCsv(ledger, range),
              )
            }
          />
          <Button
            icon="download"
            label={t("money.export.paymentsCsv")}
            onPress={() =>
              shareCsv(
                `${t("money.export.paymentsFile")}-${range.from}_${range.to}.csv`,
                paymentsCsv(ledger, range),
              )
            }
          />
        </View>
      </Section>
    </Screen>
  );
}
