import type { Locator } from '@playwright/test';

import { type App, exact, has, templated } from './app';
import { exportFile, openExport } from './exports';
import { clickRadio, confirmChange, openLog, pickBilling, saveSheet } from './flows';
import { expect, requirePersistence, test } from './fixtures';
import { date, esc, month, money, weekday } from './format';
import { type Lang, TAGS } from './i18n';
import { expectAutofocus, pickRadio } from './ui';
import { expectAccessible, expectNoOverflow } from './quality';
import { type Seed, snapshotJson } from './snapshot';

// Frozen "now" is Fri 2026-12-04. Week = Mon 30 Nov – Sun 6 Dec; month = December; year = 2026.
//
//   Ece  $50.00/h   Dec 1  60 min  = 50.00   (week, month, year)
//                   Nov 24 60 min  = 50.00   (previous week, November)
//                   2025-12-20     = 50.00   (previous year)
//   Ali  $60.00/h   Dec 2  90 min  = 90.00   (week, month, year)
//                   Nov 10 30 min  = 30.00   (November)
//                   Dec 3  cancelled, charges nothing
//   Payment: Ece paid 20.00 on Dec 2.
//   Owed all-time: Ece 150 − 20 = 130, Ali 120, Can 0.
const LESSONS = [
  { id: 'l-ece-1', date: '2026-12-01', start_time: '16:00', duration_min: 60, student_id: 's-ece', topic: 'Türev', rate_cents: 5000, status: 'done', billable: 1 },
  { id: 'l-ali-1', date: '2026-12-02', start_time: '17:00', duration_min: 90, student_id: 's-ali', topic: 'Kuvvet', rate_cents: 6000, status: 'done', billable: 1 },
  { id: 'l-ali-x', date: '2026-12-03', start_time: '17:00', duration_min: 60, student_id: 's-ali', topic: '', rate_cents: 6000, status: 'cancelled', billable: 0 },
  { id: 'l-ece-0', date: '2026-11-24', start_time: '16:00', duration_min: 60, student_id: 's-ece', topic: 'Limit', rate_cents: 5000, status: 'done', billable: 1 },
  { id: 'l-ali-0', date: '2026-11-10', start_time: '17:00', duration_min: 30, student_id: 's-ali', topic: 'Hız', rate_cents: 6000, status: 'done', billable: 1 },
  { id: 'l-ece-y', date: '2025-12-20', start_time: '16:00', duration_min: 60, student_id: 's-ece', topic: 'Eski', rate_cents: 5000, status: 'done', billable: 1 },
];

const ledger = (lang: 'en' | 'tr', extra: Seed = {}): Seed => ({
  settings: { currency: lang === 'tr' ? 'TRY' : 'USD', teacherName: 'Ayşe Hoca' },
  students: [
    { id: 's-ece', name: 'Ece Şahin', subject: 'Matematik', color: 1, rate_cents: 5000 },
    { id: 's-ali', name: 'Ali Çelik', subject: 'Fizik', color: 2, rate_cents: 6000 },
    { id: 's-can', name: 'Can Öz', subject: 'Kimya', color: 3 }, // no own rate: the default rate applies
  ],
  lessons: LESSONS,
  payments: [{ id: 'p-ece-1', student_id: 's-ece', date: '2026-12-02', amount_cents: 2000, method: 'cash', note: '' }],
  ...extra,
});

/**
 * Merge `data` into the workspace through Settings → Restore backup. Waits for the "Restored N records" message: the
 * Merge button also disappears while it is merely busy (its label is hidden then), long before the transaction commits.
 */
async function restore(app: App, data: Seed) {
  const { page, t } = app;
  await app.go('settings');
  await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(snapshotJson(data)) });
  await page.getByRole('button', { name: exact(t('settings.backup.merge')) }).click();
  await expect(page.getByRole('status').filter({ hasText: new RegExp(esc(t('settings.backup.done', { count: 99 })).replace('99', '\\d+')) })).toBeVisible();
}

/** A workspace with exactly `data`: onboarding without samples, then a backup restored through Settings. */
async function seed(app: App, data: Seed) {
  await app.seedEmpty();
  await restore(app, data);
  await app.go('money');
  await expect(app.page.getByRole('heading', { level: 1, name: app.t('common.tabs.earnings') })).toBeVisible();
}

const dur = (min: number, lang: Lang) => `${Math.floor(min / 60) ? `${Math.floor(min / 60)}${lang === 'tr' ? ' sa' : 'h'}` : ''}${min % 60 ? `${Math.floor(min / 60) ? ' ' : ''}${min % 60}${lang === 'tr' ? ' dk' : 'm'}` : ''}`;

/** Unpaid-row action: visible "Record", accessible name "Record payment from <name>" (word order differs per language). */
const recordBtn = (app: App) => templated(app, 'money.owes.recordFor');
const main = (app: App) => app.page.getByRole('main');
/** The value shown next to a summary label ("Earned", "Received", "Owed", "Time"). */
const stat = (app: App, key: string): Locator => main(app).getByText(app.t(key), { exact: true }).last().locator('..');
const period = (app: App, p: 'week' | 'month' | 'year') => pickRadio(app.page.getByRole('radio', { name: exact(app.t(`money.period.${p}`)) }));
const step = (app: App, p: 'week' | 'month' | 'year', dir: 'prev' | 'next') => app.page.getByRole('button', { name: exact(app.t(`money.nav.${dir}`, { period: app.t(`money.period.${p}`).toLowerCase() })) });
const section = (app: App, titleKey: string) => main(app).locator('section').filter({ has: app.page.getByRole('heading', { level: 2, name: exact(app.t(titleKey)) }) });

/** Parse RFC 4180 CSV (quoted cells, doubled quotes, CRLF), dropping the BOM. */
function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  const src = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') (cell += '"'), i++;
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') (row.push(cell), (cell = ''));
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows;
}

/** Earnings → Export → CSV (comma-separated, whatever the language) of one dataset for the period on screen. */
async function download(app: App, what: 'lessons' | 'payments') {
  await openExport(app);
  const f = await exportFile(app, { what, format: 'csv', delimiter: 'comma' });
  return { name: f.name, text: f.text };
}

test.describe('earnings', () => {
  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  test('week, month and year totals match the logged lessons; prev/next walk the periods', async ({ page, app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    // Month is the default: December has 50 + 90 (the cancelled lesson charges nothing), 20 received, 250 still owed overall.
    await expect(main(app).getByRole('heading', { level: 2, name: month('2026-12-01', lang) })).toBeVisible();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));
    await expect(stat(app, 'money.summary.received')).toContainText(m(2000));
    await expect(stat(app, 'money.summary.outstanding')).toContainText(m(25000));
    await expect(stat(app, 'money.summary.hours')).toContainText(dur(150, lang));
    await expect(stat(app, 'money.summary.hours')).toContainText(t('money.summary.lessons', { count: 2 }));

    // Week: the same two lessons, labelled Mon 30 Nov – Sun 6 Dec.
    await period(app, 'week');
    await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-11-30', lang)} – ${date('2026-12-06', lang)}` })).toBeVisible();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));
    // The chart has one bar per weekday and the amounts sit on Tue and Wed.
    const tue = weekday('2026-12-01', lang, 'short');
    const wed = weekday('2026-12-02', lang, 'short');
    await expect(main(app).getByRole('img', { name: t('money.chart.bar', { label: tue, amount: m(5000) }) })).toBeVisible();
    await expect(main(app).getByRole('img', { name: t('money.chart.bar', { label: wed, amount: m(9000) }) })).toBeVisible();

    // Previous week: only Ece's 24 Nov lesson.
    await step(app, 'week', 'prev').click();
    await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-11-23', lang)} – ${date('2026-11-29', lang)}` })).toBeVisible();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(5000));
    await expect(stat(app, 'money.summary.received')).toContainText(m(0));
    await expect(stat(app, 'money.summary.hours')).toContainText(dur(60, lang));
    // Next, next: the week after this one is empty and says so instead of drawing bars.
    await step(app, 'week', 'next').click();
    await step(app, 'week', 'next').click();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(0));
    await expect(main(app).getByText(t('money.chart.empty'))).toBeVisible();
    await expect(main(app).getByRole('img', { name: has(': ') })).toHaveCount(0);

    // Switching period jumps back to now.
    await period(app, 'month');
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));
    await step(app, 'month', 'prev').click();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(8000)); // 24 Nov (50) + 10 Nov (30)
    await expect(stat(app, 'money.summary.hours')).toContainText(dur(90, lang));
    await expect(stat(app, 'money.summary.hours')).toContainText(t('money.summary.lessons', { count: 2 }));
    await step(app, 'month', 'next').click();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));

    // Year: 2026 has four billed lessons; 2025 only Ece's old one; the bars name their amounts per month.
    await period(app, 'year');
    await expect(main(app).getByRole('heading', { level: 2, name: '2026' })).toBeVisible();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(22000));
    await expect(main(app).getByRole('img', { name: has(m(8000)) })).toHaveCount(1); // November
    await expect(main(app).getByRole('img', { name: has(m(14000)) })).toHaveCount(1); // December
    await step(app, 'year', 'prev').click();
    await expect(main(app).getByRole('heading', { level: 2, name: '2025' })).toBeVisible();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(5000));
    await expect(stat(app, 'money.summary.outstanding')).toContainText(m(25000)); // owed is all-time, whatever the period
    await step(app, 'year', 'next').click();
    await expect(stat(app, 'money.summary.earned')).toContainText(m(22000));
  });

  test('unpaid lists who owes what, biggest first; the breakdown and payments list follow the period', async ({ app, t, lang }) => {
    const unpaid = section(app, 'money.owes.title');
    const rows = unpaid.getByRole('link');
    await expect(rows).toHaveCount(2);
    await expect(rows.nth(0)).toContainText('Ece Şahin');
    await expect(rows.nth(0)).toContainText(money(13000, 'USD', lang));
    await expect(rows.nth(1)).toContainText('Ali Çelik');
    await expect(rows.nth(1)).toContainText(money(12000, 'USD', lang));
    await expect(unpaid.getByRole('button', { name: recordBtn(app) })).toHaveCount(2);

    const breakdown = section(app, 'money.breakdown.title').getByRole('link');
    await expect(breakdown).toHaveCount(2);
    await expect(breakdown.first()).toContainText('Ali Çelik'); // 90.00 > 50.00
    await expect(breakdown.first()).toContainText(`${t('money.summary.lessons', { count: 1 })} · ${dur(90, lang)}`);
    await expect(breakdown.last()).toContainText(t('money.breakdown.received', { amount: money(2000, 'USD', lang) }));

    const payments = section(app, 'money.payments.title');
    await expect(payments.getByRole('button')).toHaveCount(1);
    await expect(payments.getByRole('button')).toContainText(`${date('2026-12-02', lang)} · ${t('money.methods.cash')}`);
    await step(app, 'month', 'prev').click();
    await expect(section(app, 'money.payments.title')).toHaveCount(0); // nothing was received in November
    await step(app, 'month', 'next').click();

    // A row opens the person.
    await rows.first().click();
    await expect(app.page.getByRole('heading', { level: 1, name: 'Ece Şahin' })).toBeVisible();
  });

});

test('a workspace with no lessons or payments shows the empty state with a way to log', async ({ page, app, t }) => {
  await app.seedEmpty();
  await app.go('money');
  await expect(main(app).getByText(t('money.empty.title'))).toBeVisible();
  await main(app).getByRole('button', { name: exact(t('common.logLesson')) }).click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleNew') })).toBeVisible();
  await expect(page).toHaveURL(/\/log/);
});

test.describe('payments', () => {
  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  test('record from the unpaid list: amount is prefilled with what is owed; save, edit, delete with a two-tap confirm', async ({ page, app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    const unpaid = section(app, 'money.owes.title');
    await unpaid.getByRole('button', { name: recordBtn(app) }).first().click(); // Ece
    const sheet = app.sheet;
    await expect(sheet.getByRole('heading', { name: t('money.payment.newTitle') })).toBeVisible();
    await expect(sheet.getByText('Ece Şahin')).toBeVisible();
    const amount = sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true });
    await expect(amount).toHaveValue('130'); // owed, as plain digits
    await expectAutofocus(amount); // amount first (not on touch screens)
    // Date: today by default, yesterday one tap away.
    await expect(sheet.getByRole('button', { name: exact(t('common.days.today')) })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByRole('button', { name: exact(t('common.days.yesterday')) }).click();
    await expect(sheet.getByLabel(t('money.payment.date'))).toHaveValue('2026-12-03');
    // Method chips toggle; the note is collapsed until asked for.
    await sheet.getByRole('button', { name: exact(t('money.methods.card')) }).click();
    await expect(sheet.getByRole('button', { name: exact(t('money.methods.card')) })).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.getByRole('textbox', { name: exact(t('money.payment.note')) })).toHaveCount(0);
    await sheet.getByRole('button', { name: exact(t('money.payment.addNote')) }).click();
    await sheet.getByRole('textbox', { name: exact(t('money.payment.note')) }).fill('March fees');
    await amount.fill('30');
    await saveSheet(app);

    // The page behind updated: 30.00 more received, Ece owes 100.00, and the payment is listed with date and method.
    await expect(stat(app, 'money.summary.received')).toContainText(m(5000));
    await expect(unpaid.getByRole('link').filter({ hasText: 'Ece Şahin' })).toContainText(m(10000));
    const payments = section(app, 'money.payments.title').getByRole('button');
    await expect(payments).toHaveCount(2);
    const row = payments.filter({ hasText: m(3000) });
    await expect(row).toContainText(`${date('2026-12-03', lang)} · ${t('money.methods.card')}`);

    // Edit: fields come back as saved; change the amount and the method.
    await row.click();
    await expect(sheet.getByRole('heading', { name: t('money.payment.editTitle') })).toBeVisible();
    await expect(sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true })).toHaveValue('30');
    await expect(sheet.getByRole('textbox', { name: exact(t('money.payment.note')) })).toHaveValue('March fees');
    await expect(sheet.getByRole('button', { name: exact(t('money.methods.card')) })).toHaveAttribute('aria-pressed', 'true');
    await sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true }).fill('45.50');
    await sheet.getByRole('button', { name: exact(t('money.methods.transfer')) }).click();
    await saveSheet(app);
    await expect(payments).toHaveCount(2); // edited in place, not duplicated
    await expect(payments.filter({ hasText: m(4550) })).toContainText(t('money.methods.transfer'));
    await expect(stat(app, 'money.summary.received')).toContainText(m(6550));

    // Delete needs a second tap.
    await payments.filter({ hasText: m(4550) }).click();
    await sheet.getByRole('button', { name: exact(t('money.payment.delete')) }).click();
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: exact(t('money.payment.deleteConfirm')) })).toBeVisible();
    await sheet.getByRole('button', { name: exact(t('money.payment.deleteConfirm')) }).click();
    await expect(sheet).toHaveCount(0);
    await expect(payments).toHaveCount(1);
    await expect(stat(app, 'money.summary.received')).toContainText(m(2000));
    await expect(unpaid.getByRole('link').filter({ hasText: 'Ece Şahin' })).toContainText(m(13000));
    await expect(page.getByText(m(4550))).toHaveCount(0);
  });

  test('a repeated save never records the payment twice (Ctrl+Enter held down)', async ({ page, app, t, lang }) => {
    await section(app, 'money.owes.title').getByRole('button', { name: recordBtn(app) }).nth(1).click(); // Ali, 120.00
    await app.sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true }).fill('10');
    await page.keyboard.press('ControlOrMeta+Enter');
    await page.keyboard.press('ControlOrMeta+Enter');
    await expect(app.sheet).toHaveCount(0);
    await expect(section(app, 'money.payments.title').getByRole('button')).toHaveCount(2);
    await expect(section(app, 'money.payments.title').getByRole('button').filter({ hasText: money(1000, 'USD', lang) })).toHaveCount(1);
  });

  test('amount must be a positive number; Save stays off until it is', async ({ app, t }) => {
    await section(app, 'money.owes.title').getByRole('button', { name: recordBtn(app) }).first().click();
    const sheet = app.sheet;
    const amount = sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true });
    const save = sheet.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeEnabled();
    for (const bad of ['abc', '0', '-5']) {
      await amount.fill(bad);
      await expect(sheet.getByText(t('money.payment.amountError'))).toBeVisible();
      await expect(save).toBeDisabled();
    }
    await amount.fill('');
    await expect(sheet.getByText(t('money.payment.amountError'))).toHaveCount(0); // empty is "not yet", not an error
    await expect(save).toBeDisabled();
    await amount.fill('12.5');
    await expect(save).toBeEnabled();
  });

  test('who paid: the picker lists every account with what it owes, biggest first; choosing one fills the amount', async ({ page, app, t, lang }) => {
    requirePersistence(page); // the sheet is opened by URL, which reloads the page
    await app.open('payment');
    const sheet = app.sheet;
    await expect(sheet.getByRole('heading', { name: t('money.payment.newTitle') })).toBeVisible();
    await expect(sheet).toHaveAttribute('data-section', 'money'); // not Today's orange, though Today is behind it
    const save = sheet.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeDisabled(); // nobody chosen
    await sheet.getByRole('button', { name: has(t('money.payment.who')), expanded: false }).click();
    const options = app.dialogs.last().getByRole('option');
    await expect(options).toHaveCount(3);
    await expect(options.nth(0)).toContainText('Ece Şahin');
    await expect(options.nth(0)).toContainText(money(13000, 'USD', lang));
    await expect(options.nth(1)).toContainText('Ali Çelik');
    await expect(options.nth(1)).toContainText(money(12000, 'USD', lang));
    await expect(options.nth(2)).toContainText('Can Öz');
    await expect(options.nth(2)).not.toContainText(money(0, 'USD', lang)); // settled accounts show no amount
    // Search is diacritic-insensitive.
    await app.dialogs.last().getByRole('combobox').fill('celik');
    await expect(options).toHaveCount(1);
    await options.first().click();
    await expect(app.dialogs).toHaveCount(1);
    await expect(sheet.getByRole('button', { name: has(`${t('money.payment.who')} Ali Çelik`) })).toBeVisible();
    await expect(sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true })).toHaveValue('120');
    await expect(save).toBeEnabled();
    await saveSheet(app);
    await expect(page).toHaveURL(/\/lessonbook\/$/); // a sheet opened by URL closes to Today
    await app.go('money');
    await expect(section(app, 'money.payments.title').getByRole('button').filter({ hasText: 'Ali Çelik' })).toContainText(money(12000, 'USD', lang));
    await expect(section(app, 'money.owes.title').getByRole('link')).toHaveCount(1); // Ali is settled
  });

  test('editing a payment keeps who paid fixed: the payer picker is for new payments only', async ({ app, t }) => {
    await section(app, 'money.payments.title').getByRole('button').first().click();
    await expect(app.sheet.getByRole('button', { name: has(t('money.payment.who')) })).toHaveCount(0);
    await expect(app.sheet.getByText('Ece Şahin')).toBeVisible();
  });
});

test.describe('exports', () => {
  test.beforeEach(async ({ page, app, lang }) => {
    // The statement prints from a hidden frame; count its print() calls (in window.name, which both windows share) instead of opening a dialog.
    await page.addInitScript(() => {
      window.print = () => {
        window.top!.name = String(Number(window.top!.name || 0) + 1);
      };
    });
    await seed(app, ledger(lang, { payments: [{ id: 'p-1', student_id: 's-ece', date: '2026-12-02', amount_cents: 2000, method: 'cash', note: 'He said "thanks", twice' }] }));
  });

  test('the lessons CSV holds the period’s lessons with amounts; it follows prev/next', async ({ app, t, lang }) => {
    const { name, text } = await download(app, 'lessons');
    expect(name).toBe(`lessonbook-${t('money.export.file.lessons')}-2026-12-01_2026-12-31.csv`);
    expect(text.startsWith('\uFEFF')).toBe(true); // BOM: spreadsheets read UTF-8
    const rows = parseCsv(text);
    expect(rows[0]).toEqual(['date', 'time', 'who', 'topic', 'duration', 'lessons', 'rate', 'amount', 'status'].map((k) => t(`money.csv.${k}`)));
    expect(rows.slice(1)).toEqual([
      ['2026-12-01', '16:00', 'Ece Şahin', 'Türev', '60', '', '50.00', '50.00', t('money.status.done')],
      ['2026-12-02', '17:00', 'Ali Çelik', 'Kuvvet', '90', '', '60.00', '90.00', t('money.status.done')],
      ['2026-12-03', '17:00', 'Ali Çelik', '', '60', '', '60.00', '0.00', t('money.status.cancelled')],
    ]);

    await step(app, 'month', 'prev').click();
    const nov = await download(app, 'lessons');
    expect(nov.name).toBe(`lessonbook-${t('money.export.file.lessons')}-2026-11-01_2026-11-30.csv`);
    expect(parseCsv(nov.text).slice(1).map((r) => [r[0], r[2], r[7]])).toEqual([
      ['2026-11-10', 'Ali Çelik', '30.00'],
      ['2026-11-24', 'Ece Şahin', '50.00'],
    ]);

    await period(app, 'week');
    const week = await download(app, 'lessons');
    expect(week.name).toBe(`lessonbook-${t('money.export.file.lessons')}-2026-11-30_2026-12-06.csv`);
    expect(parseCsv(week.text)).toHaveLength(4);
  });

  test('the payments CSV quotes awkward notes and lists payer, method and amount', async ({ app, t }) => {
    const { name, text } = await download(app, 'payments');
    expect(name).toBe(`lessonbook-${t('money.export.file.payments')}-2026-12-01_2026-12-31.csv`);
    expect(text).toContain('"He said ""thanks"", twice"'); // RFC 4180 quoting on the wire
    expect(parseCsv(text)).toEqual([['date', 'from', 'amount', 'method', 'note'].map((k) => t(`money.csv.${k}`)), ['2026-12-02', 'Ece Şahin', '20.00', t('money.methods.cash'), 'He said "thanks", twice']]);
    await step(app, 'month', 'prev').click();
    expect(parseCsv((await download(app, 'payments')).text)).toHaveLength(1); // header only
  });

  test('a statement builds a printable frame: brought-forward balance, lessons, payments, what is due', async ({ page, app, t, lang }) => {
    await section(app, 'money.breakdown.title').getByRole('button', { name: exact(t('money.statement.action', { name: 'Ece Şahin' })) }).click();
    const frame = page.locator('iframe');
    await expect(frame).toHaveCount(1);
    await expect(frame).not.toBeVisible(); // never shown: printing it must not touch the app page
    const html = (await frame.getAttribute('srcdoc')) ?? '';
    const text = html.replace(/<style[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ');
    const m = (c: number) => money(c, 'USD', lang);
    expect(text).toContain(t('money.statement.title', { name: 'Ece Şahin' }));
    expect(text).toContain(`${date('2026-12-01', lang)} – ${date('2026-12-31', lang)} · Ayşe Hoca`);
    expect(text).toContain(`${t('money.statement.balanceBefore')} ${m(10000)}`); // 24 Nov and the 2025 lesson
    expect(text).toContain('Türev');
    expect(text).toContain(`${t('money.statement.payment')} · ${t('money.methods.cash')}`);
    expect(text).toContain(`${t('money.statement.due', { date: date('2026-12-31', lang) })} ${m(13000)}`);
    expect(html).toContain(`lang="${lang}"`);
    await expect.poll(() => page.evaluate(() => window.name)).toBe('1');
  });
});

test.describe('lesson-based billing', () => {
  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  test('switching Charge by, the pay schedule or the currency says what changes, asks first, and never alters a past amount', async ({ page, app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    const dialog = page.locator('dialog[role="alertdialog"][open]');
    const radio = (key: string) => page.getByRole('radio', { name: exact(t(key)) });
    const expectAmounts = async () => {
      await app.go('money');
      await expect(stat(app, 'money.summary.earned')).toContainText(m(14000)); // December: Ece 50.00 + Ali 90.00
      const rows = section(app, 'money.owes.title').getByRole('link');
      await expect(rows.filter({ hasText: 'Ece Şahin' })).toContainText(m(13000));
      await expect(rows.filter({ hasText: 'Ali Çelik' })).toContainText(m(12000));
    };
    await app.go('settings');

    // Declining leaves the setting where it was.
    await clickRadio(radio('money.billing.lesson'));
    await expect(dialog.getByText(t('money.billing.unitToLesson'))).toBeVisible();
    await dialog.getByRole('button', { name: exact(t('common.actions.cancel')) }).click();
    await expect(radio('money.billing.hour')).toBeChecked();

    await pickBilling(app, radio('money.billing.lesson'));
    await expect(radio('money.billing.lesson')).toBeChecked();
    await expectAmounts();

    await app.go('settings');
    await clickRadio(radio('money.billing.payday'));
    await expect(dialog.getByText(t('money.billing.payToPayday'))).toBeVisible();
    await confirmChange(app);
    await page.getByRole('button', { name: exact('15') }).click();
    await expect(dialog.getByText(t('money.billing.payDay'))).toBeVisible();
    await confirmChange(app);
    await app.go('money');
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));
  });

  test('Charge by Lesson with 40-minute lessons: the log sheet counts lessons, earnings bill rate × count', async ({ page, app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    await app.go('settings');
    // Switch to per-lesson billing, 40-minute lessons, 25.00 per lesson by default.
    await pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.lesson')) }));
    await page.getByLabel(t('money.billing.length'), { exact: true }).fill('40');
    const rate = page.getByLabel(t('money.rate.perLesson'), { exact: true });
    await rate.fill(lang === 'tr' ? '25,50' : '25.50');
    await rate.blur();
    await expect(page.getByLabel(t('people.form.rate'), { exact: true })).toHaveCount(0); // the label follows the unit

    await app.go('today');
    await openLog(app);
    await app.sheet.getByRole('button', { name: has('Can Öz') }).click(); // few students: chips, no search
    const sheet = app.sheet;
    // Lesson count chips replace minute chips; one lesson is preselected.
    await expect(sheet.getByRole('button', { name: exact('1') })).toHaveAttribute('aria-pressed', 'true');
    await expect(sheet.getByRole('button', { name: has('40') })).toHaveCount(0);
    await expect(sheet.getByText(`${t('money.lesson.n', { count: 1 })} × ${m(2550)} = ${m(2550)}`)).toBeVisible();
    await sheet.getByRole('button', { name: exact('2') }).click();
    await expect(sheet.getByText(`${t('money.lesson.n', { count: 2 })} × ${m(2550)} = ${m(5100)}`)).toBeVisible();
    // "Other" takes any number.
    await sheet.getByRole('button', { name: exact(t('money.lesson.other')) }).click();
    await sheet.getByLabel(t('money.lesson.count'), { exact: true }).fill('5');
    await expect(sheet.getByText(`${t('money.lesson.n', { count: 5 })} × ${m(2550)} = ${m(12750)}`)).toBeVisible();
    await sheet.getByLabel(t('money.lesson.count'), { exact: true }).fill('2');
    await saveSheet(app);

    await app.go('money');
    // 2 lessons × 25.50 = 51.00 on top of the week's 140.00; the 80 minutes are 2 × 40.
    await period(app, 'week');
    await expect(stat(app, 'money.summary.earned')).toContainText(m(19100));
    await expect(stat(app, 'money.summary.hours')).toContainText(dur(150 + 80, lang));
    await expect(stat(app, 'money.summary.hours')).toContainText(t('money.summary.lessons', { count: 4 })); // two hourly lessons + the logged 2
    const can = section(app, 'money.breakdown.title').getByRole('link').filter({ hasText: 'Can Öz' });
    await expect(can).toContainText(m(5100));
    await expect(can).toContainText(`${t('money.summary.lessons', { count: 2 })} · ${dur(80, lang)}`); // entered 2, shown 2
    await expect(section(app, 'money.owes.title').getByRole('link').filter({ hasText: 'Can Öz' })).toContainText(m(5100));

    // The export keeps the count next to the minutes.
    const csv = parseCsv((await download(app, 'lessons')).text);
    const row = csv.find((r) => r[2] === 'Can Öz')!;
    expect(row.slice(4, 8)).toEqual(['80', '2', '25.50', '51.00']);

    // Hourly lessons already on file keep their hourly price.
    await expect(section(app, 'money.breakdown.title').getByRole('link').filter({ hasText: 'Ece Şahin' })).toContainText(m(5000));
  });
});

test.describe('payday mode', () => {
  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  async function payMonthly(app: App, day: string | RegExp) {
    const { page, t } = app;
    await app.go('settings');
    if (!(await page.getByRole('radio', { name: exact(t('money.billing.payday')) }).isChecked())) {
      await pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.payday')) }));
    }
    await page.getByRole('button', { name: day }).click();
    await confirmChange(app);
  }
  const paydays = (app: App) => section(app, 'money.payday.list').getByRole('button');
  const long = (iso: string, lang: Lang) => new Date(`${iso}T12:00:00`).toLocaleDateString(TAGS[lang], { day: 'numeric', month: 'long', year: 'numeric' });

  test('day 15: the earnings page shows the next payday and what has accrued; the first payday is recorded with a derived amount', async ({ app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    await payMonthly(app, exact('15'));
    await app.go('money');
    // Next payday Dec 15; since the last one (15 Nov) 24 Nov (50) + Dec 1 (50) + Dec 2 (90) accrued.
    await expect(main(app).getByText(t('money.payday.next', { date: date('2026-12-15', lang) }))).toBeVisible();
    await expect(main(app).getByText(t('money.payday.soFar', { amount: m(19000) }))).toBeVisible();
    // 15 Nov was recorded automatically with what its period earned (10 Nov, 30.00); the amount is derived, not typed.
    await expect(paydays(app)).toHaveCount(1);
    await expect(paydays(app).first()).toContainText(long('2026-11-15', lang));
    await expect(paydays(app).first()).toContainText(t('money.payday.received'));
    await expect(paydays(app).first()).toContainText(m(3000));
    // Payday mode hides what per-student mode shows.
    await expect(stat(app, 'money.summary.earned')).toContainText(m(14000));
    await expect(main(app).getByText(t('money.summary.outstanding'), { exact: true })).toHaveCount(0);
    await expect(section(app, 'money.owes.title')).toHaveCount(0);
    await expect(section(app, 'money.payments.title')).toHaveCount(0);
  });

  test('changing the day drops unconfirmed auto paydays and settles the new schedule', async ({ app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    await payMonthly(app, exact('15'));
    await app.go('money');
    await expect(paydays(app)).toHaveCount(1);
    await expect(paydays(app).first()).toContainText(long('2026-11-15', lang));

    await payMonthly(app, exact('1'));
    await app.go('money');
    // 15 Nov belonged to the old schedule and is gone; 1 Dec closes Nov 2 – Dec 1: 10 Nov (30) + 24 Nov (50) + 1 Dec (50).
    await expect(paydays(app)).toHaveCount(1);
    await expect(paydays(app).first()).toContainText(long('2026-12-01', lang));
    await expect(paydays(app).first()).toContainText(m(13000));
    await expect(main(app).getByText(t('money.payday.next', { date: date('2027-01-01', lang) }))).toBeVisible();
    await expect(main(app).getByText(t('money.payday.soFar', { amount: m(9000) }))).toBeVisible(); // 2 Dec (90)
  });

  test('a confirmed payday (amount edited) survives a schedule change; auto ones do not', async ({ app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    await payMonthly(app, exact('15'));
    await app.go('money');
    await paydays(app).first().click();
    const sheet = app.sheet;
    await expect(sheet.getByRole('heading', { name: t('money.payday.editTitle') })).toBeVisible();
    await expect(sheet.getByText(t('money.payday.title'), { exact: true })).toBeVisible();
    await expect(sheet.getByRole('button', { name: exact(t('money.methods.cash')) })).toHaveCount(0); // method makes no sense here
    await expect(sheet.getByRole('button', { name: has(t('money.payment.who')) })).toHaveCount(0);
    const amount = sheet.getByLabel(t('money.payment.amount', { currency: 'USD' }), { exact: true });
    await expect(amount).toHaveValue('30');
    await amount.fill('100');
    await saveSheet(app);
    await expect(paydays(app).first()).toContainText(m(10000));

    await payMonthly(app, exact('1'));
    await app.go('money');
    await expect(paydays(app)).toHaveCount(2);
    await expect(paydays(app).nth(0)).toContainText(long('2026-12-01', lang)); // new schedule: 16 Nov – 1 Dec = 24 Nov (50) + 1 Dec (50)
    await expect(paydays(app).nth(0)).toContainText(m(10000));
    await expect(paydays(app).nth(1)).toContainText(long('2026-11-15', lang)); // confirmed, stays
    await expect(paydays(app).nth(1)).toContainText(m(10000));
  });

  test('undo payday asks twice, removes it, and the schedule still shows what accrues', async ({ app, t, lang }) => {
    const m = (c: number) => money(c, 'USD', lang);
    await payMonthly(app, exact('1'));
    await app.go('money');
    await expect(paydays(app)).toHaveCount(1);
    await expect(main(app).getByText(t('money.payday.soFar', { amount: m(9000) }))).toBeVisible();

    await paydays(app).first().click();
    const sheet = app.sheet;
    await sheet.getByRole('button', { name: exact(t('money.payday.undo')) }).click();
    await expect(sheet).toBeVisible(); // first tap only asks
    await sheet.getByRole('button', { name: exact(t('money.payday.undoConfirm')) }).click();
    await expect(sheet).toHaveCount(0);
    await expect(main(app).getByText(t('money.payday.none'))).toBeVisible();
    await expect(paydays(app)).toHaveCount(0);
    // The open period is set by the schedule, not by what was recorded: still 2 Dec onwards.
    await expect(main(app).getByText(t('money.payday.soFar', { amount: m(9000) }))).toBeVisible();
  });

  test('an undone payday stays undone after the app restarts', async ({ page, app, t }) => {
    requirePersistence(page);
    await payMonthly(app, exact('1'));
    await app.go('money');
    await paydays(app).first().click();
    await app.sheet.getByRole('button', { name: exact(t('money.payday.undo')) }).click();
    await app.sheet.getByRole('button', { name: exact(t('money.payday.undoConfirm')) }).click();
    await expect(app.sheet).toHaveCount(0);
    await page.reload();
    await app.ready();
    await expect(main(app).getByText(t('money.payday.none'))).toBeVisible(); // settling on start does not bring it back
  });

  test('Per student again restores the unpaid list and hides paydays', async ({ page, app, t, lang }) => {
    await payMonthly(app, exact('15'));
    await app.go('settings');
    await pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.perAccount')) }));
    await app.go('money');
    await expect(section(app, 'money.payday.list')).toHaveCount(0);
    await expect(main(app).getByText(t('money.payday.next', { date: date('2026-12-15', lang) }))).toHaveCount(0);
    await expect(section(app, 'money.owes.title').getByRole('link')).toHaveCount(2);
  });
});

test.describe('Turkish', () => {
  test.use({ locale: 'tr-TR' });

  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  test('lira with a decimal comma everywhere; typing "30,50" and "1.250,50" both read correctly', async ({ app, t, lang }) => {
    expect(lang).toBe('tr');
    const m = (c: number) => money(c, 'TRY', 'tr');
    expect(m(14000)).toBe('₺140,00');
    await expect(stat(app, 'money.summary.earned')).toContainText('₺140,00');
    await expect(stat(app, 'money.summary.received')).toContainText('₺20,00');
    await expect(stat(app, 'money.summary.hours')).toContainText('2 sa 30 dk');
    await expect(main(app).getByRole('heading', { level: 2, name: 'Aralık 2026' })).toBeVisible();
    await expect(section(app, 'money.owes.title').getByRole('link').first()).toContainText('₺130,00');

    await section(app, 'money.owes.title').getByRole('button', { name: recordBtn(app) }).first().click();
    const amount = app.sheet.getByLabel(t('money.payment.amount', { currency: 'TRY' }), { exact: true });
    await expect(amount).toHaveValue('130');
    await amount.fill('30,50');
    await saveSheet(app);
    const row = section(app, 'money.payments.title').getByRole('button').filter({ hasText: '₺30,50' });
    await expect(row).toBeVisible();
    await expect(stat(app, 'money.summary.received')).toContainText('₺50,50');
    await expect(section(app, 'money.owes.title').getByRole('link').filter({ hasText: 'Ece Şahin' })).toContainText('₺99,50');

    // Editing shows the amount as a Turkish reader writes it.
    await row.click();
    await expect(app.sheet.getByLabel(t('money.payment.amount', { currency: 'TRY' }), { exact: true })).toHaveValue('30,50');
    await app.sheet.getByLabel(t('money.payment.amount', { currency: 'TRY' }), { exact: true }).fill('1.250,50');
    await saveSheet(app);
    await expect(section(app, 'money.payments.title').getByRole('button').filter({ hasText: '₺1.250,50' })).toBeVisible();
    await expect(stat(app, 'money.summary.received')).toContainText('₺1.270,50');
    // Overpaid: nothing owed by Ece any more.
    await expect(section(app, 'money.owes.title').getByRole('link')).toHaveCount(1);
  });

  test('the CSV has Turkish headers and machine-readable numbers', async ({ app, t }) => {
    const csv = await download(app, 'lessons');
    expect(csv.name).toBe(`lessonbook-${t('money.export.file.lessons')}-2026-12-01_2026-12-31.csv`);
    const rows = parseCsv(csv.text);
    expect(rows[0][0]).toBe(t('money.csv.date'));
    expect(rows[1].slice(6, 8)).toEqual(['50.00', '50.00']); // dot decimals, no currency symbol: spreadsheets parse them in any locale
    expect(rows[1][8]).toBe(t('money.status.done'));
  });

  test('billing settings: the rate field shows and accepts a decimal comma', async ({ page, app, t }) => {
    await app.go('settings');
    const rate = page.getByLabel(t('people.form.rate'), { exact: true });
    await rate.fill('12,5');
    await rate.blur();
    await expect(rate).toHaveValue('12,50'); // read back from storage in the Turkish mark
  });
});

test.describe('layout and quality', () => {
  test.beforeEach(async ({ app, lang }) => {
    await seed(app, ledger(lang));
  });

  test('earnings page and payment sheet: no overflow, no serious accessibility violations, every period', async ({ page, app, t }) => {
    for (const p of ['month', 'week', 'year'] as const) {
      await period(app, p);
      await expectNoOverflow(page, `earnings ${p}`);
    }
    await expectAccessible(page, 'earnings', 'main'); // the shell's logo link (sidebar) has its own a11y gate
    await section(app, 'money.owes.title').getByRole('button', { name: recordBtn(app) }).first().click();
    await expect(app.sheet.getByRole('heading', { name: t('money.payment.newTitle') })).toBeVisible();
    await expectNoOverflow(page, 'payment sheet');
    await expectAccessible(page, 'payment sheet', 'dialog[open]');
  });

  test('breakdown and payments are capped with Show all', async ({ app, t }) => {
    const students = Array.from({ length: 7 }, (_, i) => ({ id: `s-x${i}`, name: `Student ${i}`, color: i % 8 }));
    const lessons = students.map((s, i) => ({ id: `l-x${i}`, date: '2026-12-02', start_time: '10:00', duration_min: 60, student_id: s.id, topic: '', rate_cents: 1000 + i * 100, status: 'done', billable: 1 }));
    const payments = students.map((s, i) => ({ id: `p-x${i}`, student_id: s.id, date: '2026-12-03', amount_cents: 500, method: 'cash', note: '' }));
    await restore(app, { students, lessons, payments });
    await app.go('money');
    const breakdown = section(app, 'money.breakdown.title');
    await expect(breakdown.getByRole('link')).toHaveCount(5);
    await breakdown.getByRole('button', { name: has(t('ui.more', { count: 9 })) }).click();
    await expect(breakdown.getByRole('link')).toHaveCount(9);
    await breakdown.getByRole('button', { name: exact(t('ui.less')) }).click();
    await expect(breakdown.getByRole('link')).toHaveCount(5);
    const received = section(app, 'money.payments.title').getByRole('button');
    await expect(received).toHaveCount(7); // 6 rows and the toggle
    await received.filter({ hasText: t('ui.more', { count: 8 }) }).click();
    await expect(received).toHaveCount(9); // 8 rows and the toggle
  });
});
