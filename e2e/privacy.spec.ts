import type { Page } from '@playwright/test';

import { type App, exact, has } from './app';
import { expect, requirePersistence, test } from './fixtures';
import { money } from './format';

const PIN = '4821';
const MASK = '•••';

const field = (page: Page, label: string) => page.getByLabel(label, { exact: true });
const press = (page: Page, label: string) => page.getByRole('button', { name: exact(label) });

/** Settings → Privacy → turn the PIN on. The sample data is loaded, so Defne Arslan owes 147.00. */
async function enable(app: App) {
  const { page, t } = app;
  await app.go('settings');
  await page.getByRole('switch', { name: t('privacy.toggle') }).click();
  await field(page, t('privacy.new')).fill(PIN);
  await field(page, t('privacy.again')).fill(PIN);
  await press(page, t('privacy.setup.action')).click();
  await expect(page.getByRole('switch', { name: t('privacy.toggle') })).toBeChecked();
}

test('PIN lock: amounts hidden everywhere, wrong PIN stays locked, right PIN reveals, Lock now hides again', async ({ page, app, t, lang }) => {
  await app.seedSample();
  const owed = t('people.balance.owed', { amount: money(14700, lang === 'en' ? 'USD' : 'TRY', lang) });
  await app.go('students');
  await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(owed);

  await enable(app);
  // Turning it on leaves this session unlocked; Lock now (sidebar, or the Money header on phones) locks it.
  await app.go('money');
  await press(page, t('privacy.lockNow')).first().click();

  await app.go('students');
  await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(t('people.balance.owed', { amount: MASK }));
  await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).not.toContainText(owed);
  await app.go('today');

  // Money shows the locked state instead of totals, with no export in reach.
  await app.go('money');
  await expect(page.getByText(t('privacy.locked.title'))).toBeVisible();
  await expect(page.getByText(t('money.summary.earned'))).toHaveCount(0);
  await expect(press(page, t('money.export.action'))).toHaveCount(0);
  // The export sheet opened straight from its URL is locked as well, with nothing to export.
  await page.goto('export');
  await app.ready();
  await expect(app.sheet.getByText(t('privacy.locked.title'))).toBeVisible();
  await expect(app.sheet.getByRole('button', { name: exact(t('money.export.submit')) })).toHaveCount(0);
  await page.goto('money');
  await app.ready();

  // A wrong PIN shakes and stays locked.
  await press(page, t('privacy.locked.action')).click();
  await field(page, t('privacy.pin')).fill('0000');
  await app.sheet.getByRole('button', { name: exact(t('privacy.unlock.action')) }).click();
  await expect(app.sheet.getByText(t('privacy.wrong'))).toBeVisible();
  await expect(app.sheet.locator('[data-shake]')).toHaveCount(1);
  await expect(field(page, t('privacy.pin'))).toHaveValue('');

  // The right PIN reveals.
  await field(page, t('privacy.pin')).fill(PIN);
  await app.sheet.getByRole('button', { name: exact(t('privacy.unlock.action')) }).click();
  await expect(app.dialogs).toHaveCount(0);
  await expect(page.getByText(t('money.summary.earned'))).toBeVisible();
  await expect(page.getByText(t('privacy.locked.title'))).toHaveCount(0);
  await app.go('students');
  await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(owed);

  // Lock now hides again.
  await app.go('money');
  await press(page, t('privacy.lockNow')).first().click();
  await app.go('students');
  await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(t('people.balance.owed', { amount: MASK }));

  // Settings: the Money section (currency, rate, payday) is hidden too, while Privacy stays usable; unlocking there reveals it.
  await app.go('settings');
  const billing = page.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: exact(t('settings.billing.title')) }) });
  await expect(billing.getByText(t('privacy.hidden'))).toBeVisible();
  await expect(billing.getByText(t('money.billing.unit'))).toHaveCount(0);
  await expect(page.getByRole('switch', { name: t('privacy.toggle') })).toBeChecked();
  await billing.getByRole('button', { name: exact(t('privacy.locked.action')) }).click();
  await field(page, t('privacy.pin')).fill(PIN);
  await app.sheet.getByRole('button', { name: exact(t('privacy.unlock.action')) }).click();
  await expect(app.dialogs).toHaveCount(0);
  await expect(billing.getByText(t('money.billing.unit'))).toBeVisible();
  await expect(billing.getByText(t('privacy.hidden'))).toHaveCount(0);
});

test('PIN lock: a reload locks again, and turning the PIN off needs the PIN', async ({ page, app, t }) => {
  await app.seedSample();
  await enable(app);
  requirePersistence(page);
  await app.go('today'); // the database answers in order: a page that loaded data since proves the write landed
  await app.ready();
  await page.reload();
  await app.ready();
  await app.go('money');
  await expect(page.getByText(t('privacy.locked.title'))).toBeVisible();

  await app.go('settings');
  await page.getByRole('switch', { name: t('privacy.toggle') }).click();
  await field(page, t('privacy.pin')).fill('0000');
  await press(page, t('privacy.disable.action')).click();
  await expect(app.sheet.getByText(t('privacy.wrong'))).toBeVisible();
  await field(page, t('privacy.pin')).fill(PIN);
  await press(page, t('privacy.disable.action')).click();
  await expect(page.getByRole('switch', { name: t('privacy.toggle') })).not.toBeChecked();
  await app.go('money');
  await expect(page.getByText(t('money.summary.earned'))).toBeVisible();
});
