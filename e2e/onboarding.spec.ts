import { has, exact } from './app';
import { expect, requirePersistence, test } from './fixtures';
import { makeT, type Lang } from './i18n';
import { snapshotJson, TEACHER } from './snapshot';
import { choose, expectAutofocus } from './ui';

const LOCALES: [Lang, string][] = [['en', 'en-US'], ['tr', 'tr-TR']];

for (const [lang, locale] of LOCALES) {
  test.describe(`onboarding (${lang})`, () => {
    test.use({ locale });

    test('welcome, language, profile, billing, payday, students, finish', async ({ page, app, t }) => {
      await app.open();
      const progress = (n: number) => page.getByRole('progressbar', { name: t('onboarding.progress', { step: n, total: 9 }) });

      // Welcome: the device language is preselected; no Back / Skip on the first step.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.welcome.title') })).toBeVisible();
      await expect(page.getByText(t('onboarding.welcome.subtitle'))).toBeVisible();
      await expect(progress(1)).toBeVisible();
      await expect(page.getByRole('radiogroup', { name: t('onboarding.welcome.language') })).toBeVisible();
      const radios = page; // radio names stay valid when the group label changes language
      await expect(radios.getByRole('radio', { name: lang === 'en' ? 'English' : 'Türkçe' })).toBeChecked();
      await expect(page.getByRole('button', { name: exact(t('onboarding.back')) })).toHaveCount(0);
      await expect(page.getByRole('button', { name: exact(t('onboarding.skip')) })).toHaveCount(0);
      await expect(page.locator('html')).toHaveAttribute('lang', lang);

      // Switching language is instant and applies to the whole step.
      const other: Lang = lang === 'en' ? 'tr' : 'en';
      const T2 = makeT(other);
      await radios.getByRole('radio', { name: other === 'en' ? 'English' : 'Türkçe' }).check({ force: true });
      await expect(page.getByText(T2('onboarding.welcome.subtitle'))).toBeVisible();
      await expect(page.getByRole('button', { name: T2('onboarding.next') })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await radios.getByRole('radio', { name: lang === 'en' ? 'English' : 'Türkçe' }).check({ force: true });
      await expect(page.getByRole('button', { name: t('onboarding.next') })).toBeVisible();

      // Sync choice: local only is one tap; Back and Skip exist here.
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.sync.title') })).toBeVisible();
      await expect(progress(2)).toBeVisible();
      await expect(page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) })).toBeVisible();
      await expect(page.getByText(t('onboarding.sync.changeAnytime'))).toBeVisible();
      await page.getByRole('button', { name: exact(t('onboarding.back')) }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.welcome.title') })).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click();

      // You: name, character shuffle.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.profile.title') })).toBeVisible();
      const name = page.getByRole('textbox', { name: t('onboarding.profile.name') });
      await expectAutofocus(name);
      const portrait = page.getByRole('button', { name: t('onboarding.profile.randomize') }).first();
      const svgBefore = await page.locator('svg').evaluateAll((s) => s.map((e) => e.outerHTML).join());
      await portrait.click();
      await expect.poll(() => page.locator('svg').evaluateAll((s) => s.map((e) => e.outerHTML).join())).not.toBe(svgBefore);
      await name.fill('Ayşe Demir');
      // Customize opens a full-frame creator over the step; Done returns to it with the name intact.
      await page.getByRole('button', { name: t('onboarding.profile.customize') }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.profile.customizeTitle') })).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.profile.done') }).click();
      await expect(name).toHaveValue('Ayşe Demir');
      await page.getByRole('button', { name: t('onboarding.next') }).click();

      // Billing: per hour by default; per lesson reveals lesson-length chips.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.billing.title') })).toBeVisible();
      await expect(page.getByRole('radio', { name: has(t('onboarding.billing.hour')) })).toBeChecked();
      await expect(page.getByRole('button', { name: t('onboarding.billing.minutes', { m: 45 }) })).toHaveCount(0);
      await page.getByRole('radio', { name: has(t('onboarding.billing.lesson')) }).check({ force: true });
      await expect(page.getByText(t('onboarding.billing.length'))).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.billing.minutes', { m: 45 }) }).click();
      await page.getByRole('textbox', { name: t('onboarding.billing.lessonPrice') }).fill('300');
      await choose(page, t('onboarding.profile.currency'), 'EUR');
      await page.getByRole('button', { name: t('onboarding.next') }).click();

      // Pay: monthly reveals the payday picker.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.pay.title') })).toBeVisible();
      await page.getByRole('radio', { name: has(t('onboarding.pay.monthly')) }).check({ force: true });
      await expect(page.getByText(t('onboarding.pay.payday'))).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.next') }).click();

      // Privacy: no PIN by default; Reminders: lead time and check-in, both optional.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.privacy.title') })).toBeVisible();
      await expect(progress(6)).toBeVisible();
      await expect(page.getByRole('radio', { name: has(t('onboarding.privacy.off')) })).toBeChecked();
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.reminders.title') })).toBeVisible();
      await expect(progress(7)).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.next') }).click();

      // Students: Enter adds, the chip list is live, remove works, the count is plural-aware.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.students.title') })).toBeVisible();
      const add = page.getByRole('textbox', { name: t('onboarding.students.placeholder') });
      await expect(page.getByRole('button', { name: t('onboarding.students.add') })).toBeDisabled();
      await add.fill('Zeynep Kaya');
      await add.press('Enter');
      await expect(page.getByText('Zeynep Kaya')).toBeVisible();
      await expect(page.getByText(t('onboarding.students.count', { count: 1 }))).toBeVisible();
      await add.fill('Çağlar Öz');
      await page.getByRole('button', { name: t('onboarding.students.add') }).click();
      await expect(page.getByText('Çağlar Öz')).toBeVisible();
      await expect(page.getByText(t('onboarding.students.count', { count: 2 }))).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.students.remove', { name: 'Çağlar Öz' }) }).click();
      await expect(page.getByText('Çağlar Öz')).toHaveCount(0);
      await expect(page.getByText(t('onboarding.students.count', { count: 1 }))).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.next') }).click();

      // Finish: named title, no skip/back; start lands on the workspace, onboarding is gone for good.
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.finish.titleNamed', { name: 'Ayşe Demir' }) })).toBeVisible();
      await expect(progress(9)).toBeVisible();
      await page.getByRole('button', { name: t('onboarding.finish.start') }).click();
      await app.expectShell();
      await expect(page).toHaveURL(/\/lessonbook\/$/);
      await app.go('students');
      await expect(page.getByText('Zeynep Kaya').first()).toBeVisible();
      // Going back to /onboarding (no reload: an in-memory database would forget it was done) bounces to the workspace.
      await page.evaluate(() => {
        history.pushState({}, '', '/lessonbook/onboarding');
        dispatchEvent(new PopStateEvent('popstate'));
      });
      await expect(page).toHaveURL(/\/lessonbook\/$/);
    });

    test('every step can be skipped; the empty workspace says what to do next', async ({ page, app, t }) => {
      await app.seedEmpty();
      await expect(page).toHaveURL(/\/lessonbook\/$/);
      await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
      await app.go('students');
      await expect(page.getByText(t('people.list.noStudents')).first()).toBeVisible();
    });

    test('resumes at the same step after a reload', async ({ page, app, t }) => {
      await app.open();
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click();
      await page.getByRole('textbox', { name: t('onboarding.profile.name') }).fill('Mert');
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.billing.title') })).toBeVisible();
      requirePersistence(page);
      await page.reload();
      await app.ready();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.billing.title') })).toBeVisible();
      await expect(page.getByRole('progressbar', { name: t('onboarding.progress', { step: 4, total: 9 }) })).toBeVisible();
      await page.getByRole('button', { name: exact(t('onboarding.back')) }).click(); // You: the saved name is back
      await expect(page.getByRole('textbox', { name: t('onboarding.profile.name') })).toHaveValue('Mert');
    });
  });
}

test.describe('restore-aware onboarding with a Google account that has data', () => {
  test('connect → welcome back, no setup, data is there', async ({ page, app, t, google }) => {
    google.put('lessonbook-fixture-device.json', snapshotJson(TEACHER));
    await app.open();
    requirePersistence(page); // the sign-in is a full-page redirect
    await page.getByRole('button', { name: t('onboarding.next') }).click();
    await page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
    // The consent screen is mocked: Google redirects straight back to /oauth, which returns to the sync step.
    await expect(page.getByRole('heading', { level: 1, name: t('onboarding.finish.backTitle') })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText(t('onboarding.finish.backSubtitle'))).toBeVisible();
    await expect(page.getByRole('button', { name: has(t('onboarding.finish.sample')) })).toHaveCount(0); // never offered over restored data
    expect(google.consents).toBe(1);
    expect(google.log.some((l) => l.startsWith('GET'))).toBe(true);
    // Own snapshot was published after the restore.
    expect(google.byName('lessonbook-').length).toBe(2);
    await page.getByRole('button', { name: t('onboarding.finish.start') }).click();
    await app.expectShell();
    await app.go('students');
    await expect(page.getByText('Ece Şahin').first()).toBeVisible();
    await expect(page.getByText('Ali Çelik').first()).toBeVisible();
  });

  test('an account with no data continues the normal setup and keeps the connection', async ({ page, app, t, google }) => {
    await app.open();
    requirePersistence(page);
    await page.getByRole('button', { name: t('onboarding.next') }).click();
    await page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
    await expect(page.getByText(t('onboarding.sync.connected', { account: google.email! }))).toBeVisible({ timeout: 20_000 });
    await page.getByRole('button', { name: t('onboarding.next') }).click();
    await expect(page.getByRole('heading', { level: 1, name: t('onboarding.profile.title') })).toBeVisible();
  });

  test.describe('refused scope', () => {
    // The mocked 403 shows up as a failed resource load in the console.
    test.use({ allowedErrors: [/403/] });

    test('a refused Drive scope is explained and offline stays possible', async ({ page, app, t, google }) => {
      google.fault = 'scope';
      await app.open();
      requirePersistence(page);
      await page.getByRole('button', { name: t('onboarding.next') }).click();
      await page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
      await expect(page.getByText(t('settings.sync.errors.scope.message'))).toBeVisible({ timeout: 20_000 });
      await expect(page.getByRole('button', { name: t('common.actions.retry') })).toBeVisible();
    });
  });
});
