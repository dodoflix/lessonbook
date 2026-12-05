import { type ReactNode, useState } from 'react';

import { useSettings } from '@/db/settings';
import { type Account, accountKey, earnedIn, summarize } from '@/domain/charges';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { isPaydayId, openPeriod } from '@/domain/payday';
import { accountInfo, useLedger } from '@/features/money/balance';
import { paydayDates } from '@/features/money/payday';
import { buckets, type Period, periodLabel, rangeOf, shift } from '@/features/money/periods';
import { lessonsCsv, methodLabel, paymentsCsv, statementHtml } from '@/features/money/report';
import { shareCsv } from '@/features/money/share';
import { useLeaving } from '@/features/money/useLeaving';
import { LockButton, LockedState } from '@/features/privacy/Lock';
import { useEarningsLock } from '@/features/privacy/lock';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { SettingsLink } from '@/shell/SettingsLink';
import { OwnerAvatar } from '@/features/people/OwnerAvatar';
import { BarChart, Button, Capped, Card, Divider, EmptyState, Fill, Icon, IconButton, Leave, ListRow, Loading, Money as Amount, PeriodNav, printHtml, Row, Screen, Section, Segmented, Stack, Stat, Text } from '@/ui/kit';

const PERIODS = ['week', 'month', 'year'] as const;

const detailPath = (a: Account) => (a.studentId ? `/students/${a.studentId}` : `/students/group/${a.groupId}`);
const payPath = (a: Account) => `/payment?${a.studentId ? `studentId=${a.studentId}` : `groupId=${a.groupId}`}`;

export function Money() {
  const t = useT();
  const f = useFormat();
  const { currency, teacherName, payMode, paydayDay } = useSettings();
  const ledger = useLedger();
  const { locked } = useEarningsLock();
  const [period, setPeriod] = useState<Period>('month');
  const [anchor, setAnchor] = useState(today);
  const actions = (
    <>
      <LockButton variant="header" />
      <SettingsLink />
    </>
  );

  // Locked: nothing below renders, so totals, the chart, statements and CSV exports all stay out of reach.
  if (locked) {
    return (
      <Screen title={t('common.tabs.earnings')} section="money" actions={actions}>
        <LockedState />
      </Screen>
    );
  }
  if (!ledger) {
    return (
      <Screen title={t('common.tabs.earnings')} section="money" actions={actions}>
        <Loading />
      </Screen>
    );
  }
  if (!ledger.lessons.length && !ledger.payments.length) {
    return (
      <Screen title={t('common.tabs.earnings')} section="money" actions={actions}>
        <EmptyState icon="bar-chart-2" tint="money" title={t('money.empty.title')} action={<Button kind="primary" icon="plus" label={t('common.logLesson')} onClick={() => openModal('/log')} />} />
      </Screen>
    );
  }

  const range = rangeOf(period, anchor);
  const label = periodLabel(period, anchor, f);
  const periodName = t(`money.period.${period}`).toLowerCase();
  const summary = summarize(ledger.lessons, ledger.charges, ledger.payments, range);
  const named = summary.accounts.map((a) => ({ ...a, ...accountInfo(ledger, a.account), key: accountKey(a.account) }));
  const owing = named.filter((a) => a.balanceCents > 0).sort((a, b) => b.balanceCents - a.balanceCents);
  const active = named.filter((a) => a.billedCents || a.receivedCents).sort((a, b) => b.billedCents - a.billedCents);
  const payments = ledger.payments.filter((p) => p.date >= range.from && p.date <= range.to);
  const paydayMode = payMode === 'payday';
  const open = openPeriod(paydayDay, today(), paydayDates(ledger.payments));
  const soFar = earnedIn(ledger.lessons, ledger.charges, { from: open.from, to: today() });
  const paydays = ledger.payments.filter((p) => isPaydayId(p.id));

  const bars = buckets(period, range, f).map((b, i) => {
    const label = period === 'month' ? t('money.chart.week', { n: i + 1 }) : b.label;
    const cents = ledger.lessons.reduce((sum, l) => (l.date >= b.from && l.date <= b.to ? sum + ledger.charges[l.id].reduce((s, x) => s + x.cents, 0) : sum), 0);
    return { key: b.from, label, value: cents, description: t('money.chart.bar', { label, amount: f.money(cents, currency) }) };
  });

  const statement = (a: Account) => void printHtml(statementHtml(ledger, a, range, { teacherName, currency }));
  const avatarOf = (a: ReturnType<typeof accountInfo>) => <OwnerAvatar name="" avatar={a.avatar} seed={a.id} color={a.color} group={a.isGroup} /> /* decorative: the row title names it */;
  const accountLine = (a: (typeof named)[number], trailing: ReactNode, subtitle?: string, pay?: boolean) => (
    <Row key={a.key} gap="none">
      <Fill>
        <ListRow title={a.name} subtitle={[subtitle, a.archived && t('people.archived')].filter(Boolean).join(' · ') || undefined} leading={avatarOf(a)} trailing={trailing} to={detailPath(a.account)} />
      </Fill>
      {pay ? (
        <Button kind="ghost" icon="plus-circle" label={t('money.owes.recordShort')} aria-label={t('money.owes.recordFor', { name: a.name })} onClick={() => openModal(payPath(a.account))} />
      ) : (
        <IconButton icon="file-text" label={t('money.statement.action', { name: a.name })} onClick={() => statement(a.account)} />
      )}
    </Row>
  );
  const settled = new Set(named.filter((a) => a.balanceCents <= 0).map((a) => a.key));

  const paymentRow = (p: (typeof payments)[number], payer: boolean) => {
    const info = payer ? accountInfo(ledger, p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! }) : null;
    return (
      <ListRow
        key={p.id}
        title={info ? info.name : t('money.payday.title')}
        subtitle={[f.date(p.date), p.method && !isPaydayId(p.id) && methodLabel(p.method), info?.archived && t('people.archived')].filter(Boolean).join(' · ')}
        leading={info ? avatarOf(info) : <Icon name="calendar" size={22} tone="accent" />}
        trailing={<Amount cents={p.amount_cents} currency={currency} variant="bodyStrong" tone="success" />}
        onClick={() => openModal(`/payment?id=${p.id}`)}
      />
    );
  };

  return (
    <Screen title={t('common.tabs.earnings')} section="money" actions={actions}>
      <Stack gap="lg" padTop="md">
        <Stack gap="md">
          {paydayMode ? (
            <Card>
              <Row gap="md">
                <Icon name="calendar" size={22} tone="accent" />
                <Fill>
                  <Text tone="muted">{t('money.payday.next', { date: f.date(open.to) })}</Text>
                  <Text variant="heading" as="p" tabular>
                    {t('money.payday.soFar', { amount: f.money(soFar, currency) })}
                  </Text>
                </Fill>
              </Row>
            </Card>
          ) : (
            <Card>
              <Row gap="md" justify="between">
                <div>
                  <Text variant="label" tone={summary.outstandingCents ? 'warning' : 'muted'}>
                    {t('money.summary.outstanding')}
                  </Text>
                  <Amount cents={summary.outstandingCents} currency={currency} variant="statLg" as="p" countUp />
                </div>
                {summary.outstandingCents ? null : <Icon name="check-circle" size={28} tone="success" />}
              </Row>
            </Card>
          )}
          <Stack>
            <Segmented
              aria-label={t('common.tabs.earnings')}
              value={period}
              options={PERIODS.map((p) => ({ value: p, label: t(`money.period.${p}`) }))}
              onChange={(p) => {
                setPeriod(p);
                setAnchor(today());
              }}
            />
            <PeriodNav label={label} prevLabel={t('money.nav.prev', { period: periodName })} nextLabel={t('money.nav.next', { period: periodName })} onPrev={() => setAnchor(shift(period, anchor, -1))} onNext={() => setAnchor(shift(period, anchor, 1))} />
          </Stack>
        </Stack>

        <Card>
          <Stack>
            <div>
              <Text variant="label" tone="muted">
                {t('money.summary.earned')}
              </Text>
              <Amount cents={summary.billedCents} currency={currency} variant="statLg" as="p" countUp />
            </div>
            <Divider />
            <Row gap="md" align="stretch">
              <Stat label={t('money.summary.received')} value={<Amount cents={summary.receivedCents} currency={currency} variant="bodyStrong" countUp />} />
              <Stat
                label={t('money.summary.hours')}
                value={
                  <Text variant="bodyStrong" tabular>
                    {f.duration(summary.minutes)}
                  </Text>
                }
                sub={t('money.summary.lessons', { count: summary.lessons })}
              />
            </Row>
          </Stack>
        </Card>

        <Card>
          {summary.billedCents > 0 ? <BarChart key={`${period}${anchor}`} bars={bars} gap={period === 'month' ? 'md' : 'sm'} /> : <Text tone="muted">{t('money.chart.empty')}</Text>}
        </Card>
      </Stack>

      {paydayMode ? null : (
        <Section title={t('money.owes.title')} icon="alert-circle" tint="money">
          <Owing
            rows={owing}
            settled={settled}
            render={(a, leaving) => (
              <Leave key={a.key} leaving={leaving}>
                {leaving ? accountLine(a, <Icon name="check-circle" size={24} tone="success" />) : accountLine(a, <Amount cents={a.balanceCents} currency={currency} variant="bodyStrong" tone="warning" />, undefined, true)}
              </Leave>
            )}
          />
        </Section>
      )}

      {active.length ? (
        <Section title={t('money.breakdown.title')} icon="users" tint="money">
          <Capped items={active} limit={5}>
            {(shown) =>
              shown.map((a) =>
                accountLine(
                  a,
                  <Stack gap="none" align="end">
                    <Amount cents={a.billedCents} currency={currency} variant="bodyStrong" />
                    {a.receivedCents ? (
                      <Text variant="small" tone="muted" tabular>
                        {t('money.breakdown.received', { amount: f.money(a.receivedCents, currency) })}
                      </Text>
                    ) : null}
                  </Stack>,
                  `${t('money.summary.lessons', { count: a.lessons })} · ${f.duration(a.minutes)}`,
                ),
              )
            }
          </Capped>
        </Section>
      ) : null}

      {!paydayMode && payments.length ? (
        <Section title={t('money.payments.title')} icon="credit-card" tint="money">
          <Capped items={payments} limit={6}>
            {(shown) => shown.map((p) => paymentRow(p, !!(p.student_id || p.group_id)))}
          </Capped>
        </Section>
      ) : null}

      {paydayMode ? (
        <Section title={t('money.payday.list')} icon="calendar" tint="money">
          {paydays.length ? (
            <Capped items={paydays} limit={6}>
              {(shown) =>
                shown.map((p) => (
                  <ListRow
                    key={p.id}
                    title={f.date(p.date, 'long')}
                    subtitle={t('money.payday.received')}
                    leading={<Icon name="check-circle" size={22} tone="accent" />}
                    trailing={<Amount cents={p.amount_cents} currency={currency} variant="bodyStrong" tone="success" />}
                    onClick={() => openModal(`/payment?id=${p.id}`)}
                  />
                ))
              }
            </Capped>
          ) : (
            <Text tone="muted">{t('money.payday.none')}</Text>
          )}
        </Section>
      ) : null}

      <Section title={t('money.export.title')} icon="download" tint="money">
        <Row wrap>
          <Button icon="download" label={t('money.export.lessonsCsv')} onClick={() => shareCsv(`${t('money.export.lessonsFile')}-${range.from}_${range.to}.csv`, lessonsCsv(ledger, range))} />
          <Button icon="download" label={t('money.export.paymentsCsv')} onClick={() => shareCsv(`${t('money.export.paymentsFile')}-${range.from}_${range.to}.csv`, paymentsCsv(ledger, range))} />
        </Row>
      </Section>
    </Screen>
  );
}

/** The unpaid list: an account that pays up shows a check, then collapses out. */
function Owing<T extends { key: string }>({ rows, settled, render }: { rows: T[]; settled: Set<string>; render: (row: T, leaving: boolean) => ReactNode }) {
  const t = useT();
  const view = useLeaving(rows, (k) => settled.has(k));
  if (!view.length)
    return (
      <Row>
        <Icon name="check-circle" size={20} tone="success" />
        <Text tone="muted">{t('money.owes.none')}</Text>
      </Row>
    );
  return <Capped items={view} limit={5}>{(shown) => shown.map((v) => render(v.row, v.leaving))}</Capped>;
}
