import { type ReactNode, useState } from 'react';

import { useSettings } from '@/db/settings';
import { type Account, accountKey, earnedIn, summarize } from '@/domain/charges';
import { today } from '@/domain/dates';
import { useFormat } from '@/domain/format';
import { isPaydayId, openPeriod } from '@/domain/payday';
import { accountInfo, useLedger } from '@/features/money/balance';
import styles from '@/features/money/earnings.module.css';
import { paydayDates } from '@/features/money/payday';
import { buckets, type Period, periodLabel, rangeOf, shift } from '@/features/money/periods';
import { lessonsCsv, methodLabel, paymentsCsv, statementHtml } from '@/features/money/report';
import { printHtml, shareCsv } from '@/features/money/share';
import { useT } from '@/i18n';
import { openModal } from '@/nav';
import { Avatar, Button, Capped, Card, Divider, EmptyState, Icon, IconButton, ListRow, Loading, Money as Amount, Screen, Section, Segmented, Text } from '@/ui/kit';

const PERIODS = ['week', 'month', 'year'] as const;

const detailPath = (a: Account) => (a.studentId ? `/students/${a.studentId}` : `/students/group/${a.groupId}`);
const payPath = (a: Account) => `/payment?${a.studentId ? `studentId=${a.studentId}` : `groupId=${a.groupId}`}`;

export function Money() {
  const t = useT();
  const f = useFormat();
  const { currency, teacherName, payMode, paydayDay } = useSettings();
  const ledger = useLedger();
  const [period, setPeriod] = useState<Period>('month');
  const [anchor, setAnchor] = useState(today);

  if (!ledger) {
    return (
      <Screen title={t('common.tabs.earnings')} section="money">
        <Loading />
      </Screen>
    );
  }
  if (!ledger.lessons.length && !ledger.payments.length) {
    return (
      <Screen title={t('common.tabs.earnings')} section="money">
        <EmptyState icon="bar-chart-2" tint="money" title={t('money.empty.title')} action={<Button kind="primary" icon="plus" label={t('common.logLesson')} onClick={() => openModal('/log')} />} />
      </Screen>
    );
  }

  const range = rangeOf(period, anchor);
  const label = periodLabel(period, anchor, f);
  const periodName = t(`money.period.${period}`).toLowerCase();
  const summary = summarize(ledger.lessons, ledger.charges, ledger.payments, range);
  const named = summary.accounts.map((a) => ({ ...a, ...accountInfo(ledger, a.account) }));
  const owing = named.filter((a) => a.balanceCents > 0).sort((a, b) => b.balanceCents - a.balanceCents);
  const active = named.filter((a) => a.billedCents || a.receivedCents).sort((a, b) => b.billedCents - a.billedCents);
  const payments = ledger.payments.filter((p) => p.date >= range.from && p.date <= range.to);
  const paydayMode = payMode === 'payday';
  const open = openPeriod(paydayDay, today(), paydayDates(ledger.payments));
  const soFar = earnedIn(ledger.lessons, ledger.charges, { from: open.from, to: today() });
  const paydays = ledger.payments.filter((p) => isPaydayId(p.id));

  const bars = buckets(period, range, f).map((b) => ({
    ...b,
    cents: ledger.lessons.reduce((sum, l) => (l.date >= b.from && l.date <= b.to ? sum + ledger.charges[l.id].reduce((s, x) => s + x.cents, 0) : sum), 0),
  }));
  const top = Math.max(1, ...bars.map((b) => b.cents));

  const statement = (a: Account) => printHtml(statementHtml(ledger, a, range, { teacherName, currency }));
  const avatarOf = (a: ReturnType<typeof accountInfo>) => <Avatar name={a.name} avatar={a.avatar} seed={a.id} color={a.color} group={a.isGroup} />;
  const accountLine = (a: (typeof named)[number], trailing: ReactNode, subtitle?: string, pay?: boolean) => (
    <div key={accountKey(a.account)} className={styles.line}>
      <ListRow title={a.name} subtitle={subtitle} leading={avatarOf(a)} trailing={trailing} to={detailPath(a.account)} />
      {pay ? <IconButton icon="plus-circle" color="var(--accent)" label={t('money.owes.record')} onClick={() => openModal(payPath(a.account))} /> : <IconButton icon="file-text" label={t('money.statement.action', { name: a.name })} onClick={() => statement(a.account)} />}
    </div>
  );

  const stat = (title: string, value: ReactNode, sub?: string) => (
    <div className={styles.stat}>
      <Text variant="small" tone="muted" lines={1}>
        {title}
      </Text>
      {value}
      {sub ? (
        <Text variant="small" tone="muted" lines={1}>
          {sub}
        </Text>
      ) : null}
    </div>
  );

  const paymentRow = (p: (typeof payments)[number], payer: boolean) => {
    const info = payer ? accountInfo(ledger, p.student_id ? { studentId: p.student_id } : { groupId: p.group_id! }) : null;
    return (
      <ListRow
        key={p.id}
        title={info ? info.name : t('money.payday.title')}
        subtitle={[f.date(p.date), p.method && !isPaydayId(p.id) && methodLabel(p.method)].filter(Boolean).join(' · ')}
        leading={info ? avatarOf(info) : <Icon name="calendar" size={22} color="var(--accent)" />}
        trailing={<Amount cents={p.amount_cents} currency={currency} variant="bodyStrong" tone="success" />}
        onClick={() => openModal(`/payment?id=${p.id}`)}
      />
    );
  };

  return (
    <Screen title={t('common.tabs.earnings')} section="money">
      {paydayMode ? (
        <Card className={styles.payday}>
          <Icon name="calendar" size={22} />
          <div>
            <Text tone="muted">{t('money.payday.next', { date: f.date(open.to) })}</Text>
            <Text variant="heading" as="p" tabular>
              {t('money.payday.soFar', { amount: f.money(soFar, currency) })}
            </Text>
          </div>
        </Card>
      ) : null}
      <div className={styles.stack}>
        <Segmented
          aria-label={t('common.tabs.earnings')}
          value={period}
          options={PERIODS.map((p) => ({ value: p, label: t(`money.period.${p}`) }))}
          onChange={(p) => {
            setPeriod(p);
            setAnchor(today());
          }}
        />
        <div className={styles.nav}>
          <IconButton icon="chevron-left" label={t('money.nav.prev', { period: periodName })} onClick={() => setAnchor(shift(period, anchor, -1))} />
          <Text variant="heading" tabular>
            {label}
          </Text>
          <IconButton icon="chevron-right" label={t('money.nav.next', { period: periodName })} onClick={() => setAnchor(shift(period, anchor, 1))} />
        </div>
      </div>

      <Card className={styles.card}>
        <div>
          <Text variant="label" tone="muted">
            {t('money.summary.earned')}
          </Text>
          <Amount cents={summary.billedCents} currency={currency} variant="display" as="p" />
        </div>
        <Divider />
        <div className={styles.stats}>
          {stat(t('money.summary.received'), <Amount cents={summary.receivedCents} currency={currency} variant="bodyStrong" />)}
          {paydayMode ? null : stat(t('money.summary.outstanding'), <Amount cents={summary.outstandingCents} currency={currency} variant="bodyStrong" tone={summary.outstandingCents ? 'warning' : undefined} />)}
          {stat(
            t('money.summary.hours'),
            <Text variant="bodyStrong" tabular>
              {f.duration(summary.minutes)}
            </Text>,
            t('money.summary.lessons', { count: summary.lessons }),
          )}
        </div>
      </Card>

      <Card className={styles.card}>
        {summary.billedCents > 0 ? (
          <div className={styles.bars} data-period={period}>
            {bars.map((b) => (
              <div key={b.from} className={styles.bar} role="img" aria-label={t('money.chart.bar', { label: b.label, amount: f.money(b.cents, currency) })}>
                <div className={styles.area}>
                  <div className={styles.fill} data-empty={b.cents ? undefined : ''} style={{ '--h': (b.cents / top) * 100 } as React.CSSProperties} />
                </div>
                <Text variant="caption" tone="muted" className={styles.barLabel}>
                  {b.label}
                </Text>
              </div>
            ))}
          </div>
        ) : (
          <Text tone="muted">{t('money.chart.empty')}</Text>
        )}
      </Card>

      {paydayMode ? null : (
        <Section title={t('money.owes.title')} icon="alert-circle" tint="money">
          {owing.length ? (
            <Capped items={owing} limit={5}>
              {(shown) => shown.map((a) => accountLine(a, <Amount cents={a.balanceCents} currency={currency} variant="bodyStrong" tone="warning" />, undefined, true))}
            </Capped>
          ) : (
            <div className={styles.settled}>
              <Icon name="check-circle" size={20} />
              <Text tone="muted">{t('money.owes.none')}</Text>
            </div>
          )}
        </Section>
      )}

      {active.length ? (
        <Section title={t('money.breakdown.title')} icon="users" tint="money">
          <Capped items={active} limit={5}>
            {(shown) =>
              shown.map((a) =>
                accountLine(
                  a,
                  <div className={styles.right}>
                    <Amount cents={a.billedCents} currency={currency} variant="bodyStrong" />
                    {a.receivedCents ? (
                      <Text variant="small" tone="muted" tabular>
                        {t('money.breakdown.received', { amount: f.money(a.receivedCents, currency) })}
                      </Text>
                    ) : null}
                  </div>,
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
                    leading={<Icon name="check-circle" size={22} color="var(--accent)" />}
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
        <div className={styles.buttons}>
          <Button icon="download" label={t('money.export.lessonsCsv')} onClick={() => shareCsv(`${t('money.export.lessonsFile')}-${range.from}_${range.to}.csv`, lessonsCsv(ledger, range))} />
          <Button icon="download" label={t('money.export.paymentsCsv')} onClick={() => shareCsv(`${t('money.export.paymentsFile')}-${range.from}_${range.to}.csv`, paymentsCsv(ledger, range))} />
        </div>
      </Section>
    </Screen>
  );
}
