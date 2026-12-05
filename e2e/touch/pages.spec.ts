// Touch: calendar, students, money, settings and onboarding driven only by taps.
import { exact, has, templated } from '../app';
import { expect, test } from '../fixtures';
import { expectOn } from '../ui';
import { route, tap, tapChoice, tapClose, tapOpens } from '../touch';

test.describe('with the sample workspace', () => {
  test.beforeEach(async ({ app }) => {
    await app.seedSample();
  });

  test('calendar: week arrows, day strip, session sheet, schedule', async ({ page, app, t }) => {
    await tap(app.tab('calendar'));
    await tap(page.getByRole('button', { name: exact(t('calendar.nextWeek')) }));
    await tap(page.getByRole('button', { name: exact(t('calendar.prevWeek')) }));

    const days = page.locator('button[aria-describedby^="ds-"]');
    const day = days.nth(2);
    await tap(day);
    await expect(day).toHaveAttribute('aria-pressed', 'true');

    await tapOpens(app, page.getByRole('button', { name: has('Noah Johnson') }).first());
    await expect(app.sheet).toBeVisible();
    await expect.poll(() => route(page)).toBe('/session');
    await tapClose(app);

    await tapOpens(app, page.getByRole('link', { name: exact(t('common.logLesson')) }).first()); // planning is the Log sheet
    await tapClose(app);
  });

  test('students: switcher, search, row to detail and back, add student', async ({ page, app, t }) => {
    await tap(app.tab('students'));
    await tap(page.locator('label', { hasText: exact(t('people.list.groups')) }));
    await expect(page.getByRole('radio', { name: exact(t('people.list.groups')) })).toBeChecked();
    await tap(page.locator('label', { hasText: exact(t('people.list.students')) }));

    const search = page.getByRole('searchbox').or(page.getByRole('textbox', { name: has(t('common.actions.search')) })).first();
    await tap(search);
    await expect(search).toBeFocused();
    await search.fill('noa');
    await expect(page.getByRole('link', { name: has('Noah Johnson') }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: has('Defne Arslan') })).toHaveCount(0);
    await search.fill('');

    await tap(page.getByRole('link', { name: has('Noah Johnson') }).first());
    await expect.poll(() => route(page)).toMatch(/^\/students\/.+/);
    await page.goBack();

    await tapOpens(app, page.getByRole('button', { name: exact(t('people.list.addStudent')) }).first());
    await expect(app.sheet).toBeVisible();
    await tapClose(app);
  });

  test('money: periods, month arrows, record a payment', async ({ page, app, t }) => {
    await tap(app.tab('money'));
    for (const p of ['week', 'year', 'month'] as const) {
      await tap(page.locator('label', { hasText: exact(t(`money.period.${p}`)) }));
      await expect(page.getByRole('radio', { name: exact(t(`money.period.${p}`)) })).toBeChecked();
    }
    const month = t('money.period.month').toLowerCase();
    await tap(page.getByRole('button', { name: exact(t('money.nav.prev', { period: month })) }));
    await tap(page.getByRole('button', { name: exact(t('money.nav.next', { period: month })) }));

    await tapOpens(app, page.getByRole('button', { name: templated(app, 'money.owes.recordFor') }).first());
    await expect(app.sheet).toBeVisible();
    await expect.poll(() => route(page)).toBe('/payment');
    await tapClose(app);

  });

  test('settings: name, language, backup export and restore, sample data asks first', async ({ page, app, t }) => {
    await tap(app.tab('settings'));
    const name = page.getByLabel(t('settings.profile.name'), { exact: true });
    await tap(name);
    await name.fill('Zed');
    await expect(name).toHaveValue('Zed');

    await tap(page.locator('label', { hasText: 'Türkçe' }));
    await expect(page.getByRole('radio', { name: 'Türkçe' })).toBeChecked();
    await tap(page.locator('label', { hasText: 'English' }));
    await expect(page.getByRole('radio', { name: 'English' })).toBeChecked();

    const [download] = await Promise.all([page.waitForEvent('download'), tap(page.getByRole('button', { name: has(t('settings.backup.export')) }))]);
    expect(download.suggestedFilename()).toMatch(/^lessonbook-backup-.*\.json$/);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tap(page.getByRole('button', { name: has(t('settings.backup.restore')) }))]);
    expect(chooser.isMultiple()).toBe(false);

    // Adding the samples (with data in the workspace) or removing them asks first; Cancel changes nothing.
    const sample = page.getByRole('button', { name: exact(t('settings.sample.load')) }).or(page.getByRole('button', { name: exact(t('settings.sample.remove')) }));
    if (await sample.count()) {
      await tap(sample);
      const ask = page.locator('dialog[role="alertdialog"][open]');
      await expect(ask).toBeVisible();
      await tap(ask.getByRole('button', { name: exact(t('common.actions.cancel')) }));
      await expect(ask).toHaveCount(0);
    }
  });

  test('log sheet: owner, chips, date and Save by touch', async ({ page, app, t }) => {
    await tapOpens(app, page.getByRole('link', { name: exact(t('common.logLesson')) }).first());
    await tap(app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }));
    await tap(app.dialogs.last().getByRole('option').first());
    await tap(app.sheet.getByRole('button', { name: exact(t('common.duration.m', { m: 30 })) }));
    await tap(app.sheet.getByRole('button', { name: exact(t('common.days.yesterday')) }));
    await expectOn(app.sheet.getByRole('button', { name: exact(t('common.days.yesterday')) }));
    await tap(app.sheet.getByRole('button', { name: exact(t('common.actions.save')) }));
    await expect(app.dialogs).toHaveCount(0);
    await expect.poll(() => route(page)).toBe('/');
  });
});

test('onboarding: every step works by touch and ends on Today', async ({ page, app, t }) => {
  await app.open();
  const button = (name: string | RegExp) => page.getByRole('button', { name });

  const [first, second] = [page.getByRole('radio').first(), page.getByRole('radio').nth(1)];
  await tapChoice(second);
  await expect(second).toBeChecked();
  await tapChoice(first);
  await expect(first).toBeChecked();
  await tap(button(has(t('onboarding.next'))));

  await tap(button(exact(t('onboarding.back'))));
  await expect(first).toBeVisible();
  await tap(button(has(t('onboarding.next'))));
  await tap(button(has(t('onboarding.sync.localTitle'))));

  const name = page.getByRole('textbox').first();
  await tap(name);
  await name.pressSequentially('Ayse', { delay: 20 });
  await expect(name).toHaveValue('Ayse');
  const shuffle = button(has(t('onboarding.profile.randomize'))).first(); // the character portrait is itself a Shuffle button
  const before = await shuffle.innerHTML();
  await tap(shuffle);
  await expect.poll(() => shuffle.innerHTML()).not.toBe(before);
  await tap(button(has(t('onboarding.next'))));

  // Billing: tile, rate, length chip.
  const tile = page.getByRole('radio', { name: has(t('onboarding.billing.lesson')) }).first();
  await tapChoice(tile);
  await expect(tile).toBeChecked();
  const rate = page.getByRole('textbox').first();
  await tap(rate);
  await rate.pressSequentially('25', { delay: 20 });
  await expect(rate).toHaveValue('25');
  const chip = button(exact(t('onboarding.billing.minutes', { m: 45 })));
  await tap(chip);
  await expectOn(chip);
  await tap(button(has(t('onboarding.next'))));

  // Pay: monthly tile shows the payday.
  const monthly = page.getByRole('radio', { name: has(t('onboarding.pay.monthly')) }).first();
  await tapChoice(monthly);
  await expect(monthly).toBeChecked();
  await tap(button(has(t('onboarding.next'))));

  // Privacy and Reminders are optional: continue past both.
  await expect(page.getByRole('heading', { level: 1, name: t('onboarding.privacy.title') })).toBeVisible();
  await tap(button(has(t('onboarding.next'))));
  await expect(page.getByRole('heading', { level: 1, name: t('onboarding.reminders.title') })).toBeVisible();
  await tap(button(has(t('onboarding.next'))));

  // Students: add, remove, skip.
  const who = page.getByRole('textbox').first();
  await tap(who);
  await who.pressSequentially('Mia', { delay: 20 });
  await tap(button(exact(t('onboarding.students.add'))));
  await expect(page.getByRole('listitem').filter({ hasText: 'Mia' })).toBeVisible();
  await tap(button(exact(t('onboarding.students.remove', { name: 'Mia' }))));
  await expect(page.getByRole('listitem').filter({ hasText: 'Mia' })).toHaveCount(0);
  await tap(button(exact(t('onboarding.skip'))));

  await tap(button(has(t('onboarding.finish.sample'))));
  await app.expectShell();
});
