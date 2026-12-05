// Quality gates on every screen: no horizontal overflow, no layout shift on load or when toggling the main
// controls, accessible (axe serious/critical), in both languages and colour schemes. Console errors and
// unhandled rejections fail every test through the shared fixture.
import type { Page } from '@playwright/test';

import { type App, exact, has } from './app';
import { closeSheet, openLog, pickBilling, pickOwner } from './flows';
import { expect, test } from './fixtures';
import { expectAccessible, expectNoOverflow, expectStable, settle, shiftTotal, supportsShifts } from './quality';
import { pickRadio } from './ui';

const COMBOS = [
  { name: 'en light', locale: 'en-US', colorScheme: 'light' as const },
  { name: 'tr dark', locale: 'tr-TR', colorScheme: 'dark' as const },
];

/** Run all three gates on what is on screen now. */
async function gates(page: Page, label: string, include?: string) {
  await settle(page); // entrance animations (Reveal, sheets) must be done before measuring
  await expectNoOverflow(page, label);
  await expectAccessible(page, label, include);
}

/** Layout shift while a screen loads and settles (Chromium reports it; elsewhere the check is skipped). */
async function settlesWithoutShift(page: Page, load: () => Promise<unknown>, label: string) {
  const before = await shiftTotal(page);
  await load();
  await settle(page);
  if (await supportsShifts(page)) expect.soft((await shiftTotal(page)) - before, `layout shift while loading ${label}`).toBeLessThan(0.05);
}

for (const c of COMBOS) {
  test.describe(`screens (${c.name})`, () => {
    // Firefox cancels in-flight font downloads when a step switches language: not an app error.
    test.use({ locale: c.locale, colorScheme: c.colorScheme });

    test('onboarding steps', async ({ page, app, t }) => {
      await app.open();
      await gates(page, 'onboarding welcome');
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await gates(page, 'onboarding sync');
      await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click();
      await gates(page, 'onboarding you');
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await gates(page, 'onboarding billing');
      await pickRadio(page.getByRole('radio', { name: has(t('onboarding.billing.lesson')) }));
      await expectStable(page, () => pickRadio(page.getByRole('radio', { name: has(t('onboarding.billing.hour')) })), 'billing unit toggle');
      await gates(page, 'onboarding billing (hour)');
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await gates(page, 'onboarding pay');
      await expectStable(page, () => pickRadio(page.getByRole('radio', { name: has(t('onboarding.pay.monthly')) })), 'pay mode toggle');
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await gates(page, 'onboarding students');
      await page.getByRole('button', { name: exact(t('onboarding.skip')) }).click();
      await gates(page, 'onboarding finish');
    });

    test.describe('workspace', () => {
      test.beforeEach(async ({ app }) => {
        await app.seedSample();
      });

      test('today, calendar, students, earnings, settings', async ({ page, app, t }) => {
        await gates(page, 'today');
        for (const [tab, label] of [['calendar', 'calendar'], ['students', 'students'], ['money', 'earnings'], ['settings', 'settings']] as const) {
          await settlesWithoutShift(page, () => app.go(tab), label);
          await gates(page, label);
        }
      });

      test('main controls do not shift the layout', async ({ page, app, t, isPhone }) => {
        await app.go('calendar');
        await expectStable(page, () => page.getByRole('button', { name: t('calendar.nextWeek') }).click(), 'calendar next week');
        await expectStable(page, () => page.getByRole('button', { name: t('calendar.prevWeek') }).click(), 'calendar previous week');
        if (!isPhone) {
          await expectStable(page, () => pickRadio(page.getByRole('radio', { name: exact(t('calendar.view.agenda')) })), 'calendar agenda view');
          await gates(page, 'calendar agenda');
        }
        await app.go('students');
        await expectStable(page, () => pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) })), 'students/groups switch');
        await expectStable(page, () => pickRadio(page.getByRole('radio', { name: exact(t('people.list.students')) })), 'groups/students switch');
        await expectStable(page, () => page.getByRole('searchbox', { name: exact(t('common.actions.search')) }).fill('mia'), 'search');
        await app.go('money');
        for (const p of ['week', 'year', 'month'] as const) await expectStable(page, () => pickRadio(page.getByRole('radio', { name: exact(t(`money.period.${p}`)) })), `earnings ${p}`);
        await expectStable(page, () => page.getByRole('button', { name: has(t('money.nav.prev', { period: t('money.period.month') }).slice(0, 8)) }).first().click(), 'earnings previous period');
        await app.go('settings');
        await expectStable(page, () => pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.lesson')) })), 'billing unit');
        await expectStable(page, () => pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.payday')) })), 'pay mode');
        await gates(page, 'settings (lesson billing, payday)');
      });

      // Three tests, not one: each measures ~10 screens and a single long test sits near the per-test timeout on slow browsers.
      test('student detail and its sheets', async ({ page, app, t }) => {
        await app.go('students');
        await page.getByRole('link', { name: has('Mia Chen') }).first().click();
        await expect(page.getByRole('heading', { level: 1, name: 'Mia Chen' })).toBeVisible();
        await gates(page, 'student detail');
        await page.getByRole('button', { name: exact(t('people.actions.report')) }).click();
        await expect(app.sheet).toBeVisible();
        await gates(page, 'report sheet', 'dialog[open]');
        await closeSheet(app);
        await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
        await gates(page, 'student form', 'dialog[open]');
        await closeSheet(app);
        await page.getByRole('button', { name: t('avatar.edit') }).first().click();
        await gates(page, 'avatar sheet', 'dialog[open]');
        await closeSheet(app);
        await page.getByRole('button', { name: exact(t('people.actions.payment')) }).click();
        await gates(page, 'payment sheet', 'dialog[open]');
        await closeSheet(app);
      });

      test('group detail and the log sheet', async ({ page, app, t }) => {
        await app.go('students');
        await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
        await page.getByRole('link', { name: has(t('settings.sample.groups.maths')) }).first().click();
        await expect(page.getByRole('heading', { level: 1, name: t('settings.sample.groups.maths') })).toBeVisible();
        await gates(page, 'group detail');
        await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
        await gates(page, 'group form', 'dialog[open]');
        await closeSheet(app);

        await openLog(app);
        await gates(page, 'log sheet (choose who)', 'dialog[open]');
        await pickOwner(app, t('settings.sample.groups.maths'));
        // Save enables once the group's default length loads; its fade from disabled would otherwise race axe.
        await expect(app.sheet.getByRole('button', { name: exact(t('common.actions.save')) })).toBeEnabled();
        await gates(page, 'log sheet (group)', 'dialog[open]');
        await expectStable(page, () => app.sheet.getByRole('button', { name: exact(t('capture.log.notes')) }).click(), 'log: add notes');
        await expectStable(page, () => app.sheet.getByRole('radio', { name: exact(t('capture.status.no_show')) }).click({ force: true }), 'log: status');
        await expectStable(page, () => app.sheet.getByRole('button', { name: exact(t('capture.log.date')) }).click(), 'log: date');
        await gates(page, 'log sheet (expanded)', 'dialog[open]');
        await closeSheet(app);
      });

      test('calendar sheets', async ({ page, app, t }) => {
        await app.go('calendar');
        // Planning is the Log sheet with a future date: lesson fields give way to a time and a weekly repeat.
        await openLog(app);
        await pickOwner(app, 'Mia Chen');
        await app.sheet.getByRole('button', { name: exact(t('capture.log.date')) }).click();
        await app.sheet.getByLabel(t('capture.log.date'), { exact: true }).last().fill('2026-12-05');
        await expect(app.sheet.getByRole('heading', { name: t('capture.log.titlePlan') })).toBeVisible();
        await gates(page, 'plan sheet', 'dialog[open]');
        await expectStable(page, () => app.sheet.getByRole('switch', { name: exact(t('capture.log.repeat')) }).click(), 'plan: repeat weekly');
        await gates(page, 'plan sheet (weekly)', 'dialog[open]');
        await closeSheet(app);
        await page.getByRole('main').getByRole('button', { name: /^Noah Johnson( |$)/ }).first().click();
        await gates(page, 'session sheet', 'dialog[open]');
      });
    });
  });
}

test('static legal pages are accessible in both languages', async ({ page }) => {
  for (const path of ['privacy/', 'terms/']) {
    await page.goto(path);
    await expectNoOverflow(page, path);
    await expectAccessible(page, path);
  }
});
