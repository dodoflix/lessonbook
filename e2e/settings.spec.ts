import { readFileSync } from 'node:fs';

import type { Page } from '@playwright/test';

import { App, exact, has } from './app';
import { expect, requirePersistence, test } from './fixtures';
import { amount, money } from './format';
import { type Lang, makeT } from './i18n';
import { snapshotJson, TEACHER } from './snapshot';
import { confirmChange } from './flows';
import { pickRadio } from './ui';

const LOCALES: [Lang, string][] = [['en', 'en-US'], ['tr', 'tr-TR']];
const NAME = { en: 'English', tr: 'Türkçe' } as const;

const mark = (page: Page) => page.evaluate(() => Reflect.set(window, '__alive', 1)); // survives only without a page load
const marked = (page: Page) => page.evaluate(() => Reflect.get(window, '__alive'));
/** A Chromium-style install offer; `prompt()` counts its calls. */
const offerInstall = (page: Page) =>
  page.evaluate(() => {
    const e = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
      prompt: async () => void Reflect.set(window, '__prompted', (Reflect.get(window, '__prompted') ?? 0) + 1),
    });
    window.dispatchEvent(e);
  });
const prompted = (page: Page) => page.evaluate(() => Reflect.get(window, '__prompted'));

const heading = (page: Page, text: string) => page.getByRole('heading', { level: 1, name: text });
/** Pick a currency by search; with sample data on screen the change asks first (`same` = already selected, so it does not). */
async function chooseCurrency(page: Page, app: App, code: string, search: string, same = false) {
  await currencyTrigger(page, app).click();
  const picker = page.locator('dialog[open]').last();
  await picker.getByRole('combobox').fill(search);
  await picker.getByRole('option', { name: has(code) }).first().click();
  if (same) await expect(page.locator('dialog[open]')).toHaveCount(0);
  else await confirmChange(app, app.t('money.billing.change'));
}
const currencyTrigger = (page: Page, app: App) => page.getByRole('button', { name: has(app.t('onboarding.profile.currency')) }).first();

for (const [lang, locale] of LOCALES) {
  test.describe(`settings (${lang})`, () => {
    test.use({ locale });

    test('language switches instantly, without a reload, and reformats money and dates', async ({ page, app, t }) => {
      await app.seedSample();
      const other: Lang = lang === 'en' ? 'tr' : 'en';
      const T2 = makeT(other);
      // Defne Arslan owes 147.00 in the sample (USD under en-US, the device currency in tr-TR).
      const currency = lang === 'en' ? 'USD' : 'TRY';
      await app.go('students');
      const defne = page.getByRole('link', { name: has('Defne Arslan') }).first();
      await expect(defne).toContainText(t('people.balance.owed', { amount: money(14700, currency, lang) }));

      await app.go('settings');
      await expect(heading(page, t('settings.title'))).toBeVisible();
      await mark(page);
      await pickRadio(page.getByRole('radio', { name: NAME[other] }));

      await expect(heading(page, T2('settings.title'))).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(page.getByRole('heading', { level: 2, name: T2('settings.profile.title') })).toBeVisible();
      await expect(page.getByRole('heading', { level: 2, name: T2('reminders.settings.title') })).toBeVisible();
      await expect(page.getByRole('button', { name: has(T2('settings.backup.export')) })).toBeVisible();
      await expect(page.getByRole('radio', { name: NAME[other] })).toBeChecked();
      expect(await marked(page), 'no page load happened').toBe(1);

      // Money keeps its currency but follows the new language's number format; navigation labels switch too.
      await page.getByRole('link', { name: exact(T2('common.tabs.students')) }).first().click();
      await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(T2('people.balance.owed', { amount: money(14700, currency, other) }));

      // Today's header date follows the language.
      await page.getByRole('link', { name: exact(T2('common.tabs.today')) }).first().click();
      await expect(page.getByText(new Date(2026, 11, 4).toLocaleDateString(other === 'en' ? 'en-US' : 'tr-TR', { weekday: 'long' })).first()).toBeVisible();

      // And back, still instantly.
      await page.getByRole('link', { name: exact(T2('common.tabs.settings')) }).first().click();
      await pickRadio(page.getByRole('radio', { name: NAME[lang] }));
      await expect(heading(page, t('settings.title'))).toBeVisible();
      expect(await marked(page)).toBe(1);
    });

    test('the choice is remembered across a reload', async ({ page, app }) => {
      await app.seedEmpty();
      await app.go('settings');
      const other: Lang = lang === 'en' ? 'tr' : 'en';
      await pickRadio(page.getByRole('radio', { name: NAME[other] }));
      requirePersistence(page);
      // The language is written asynchronously; the database worker answers in order, so a page that has loaded its data since proves the write landed.
      await page.getByRole('link', { name: exact(makeT(other)('common.tabs.today')) }).first().click();
      await app.ready();
      await app.open('settings'); // a fresh load of the page
      await expect(page.locator('html')).toHaveAttribute('lang', other);
      await expect(heading(page, makeT(other)('settings.title'))).toBeVisible();
    });

    test('currency: search by English or Turkish name, symbol formatting follows', async ({ page, app, t }) => {
      await app.seedSample();
      await app.go('settings');
      const trigger = currencyTrigger(page, app);
      await expect(trigger).toContainText(lang === 'en' ? 'USD' : 'TRY');

      // Turkish and English names both find the code, whatever the UI language is.
      await chooseCurrency(page, app, 'GBP', 'sterlin');
      await expect(trigger).toContainText('GBP');
      await chooseCurrency(page, app, 'CHF', 'swiss');
      await expect(trigger).toContainText('CHF');
      await chooseCurrency(page, app, 'CHF', 'frang', true);
      await chooseCurrency(page, app, 'USD', 'dolar');
      await expect(trigger).toContainText('USD');
      await chooseCurrency(page, app, 'EUR', 'Euro');
      await expect(trigger).toContainText('EUR');

      // Diacritics are folded: "lirasi" finds the Turkish lira.
      await chooseCurrency(page, app, 'TRY', 'lirasi');
      await expect(trigger).toContainText('TRY');
      await expect(trigger).toContainText(/lira/i);

      // The empty search says so instead of showing nothing.
      await trigger.click();
      await page.locator('dialog[open]').getByRole('combobox').fill('zzzz');
      await expect(page.locator('dialog[open]').getByText(t('ui.select.empty'))).toBeVisible();
      await page.keyboard.press('Escape');

      // The new currency shows in money views, formatted for the language.
      await app.go('students');
      await expect(page.getByRole('link', { name: has('Defne Arslan') }).first()).toContainText(t('people.balance.owed', { amount: money(14700, 'TRY', lang) }));
      expect(money(14700, 'TRY', lang)).toContain('₺');
      expect(amount(14700, lang)).toBeTruthy();
    });

    test('onboarding: a saved rate comes back with the language\'s decimal mark', async ({ page, app, t }) => {
      await app.open();
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click();
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      const mark = lang === 'en' ? '.' : ',';
      await page.getByRole('textbox', { name: t('onboarding.billing.hourRate') }).fill(`300${mark}5`);
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await expect(page.getByRole('heading', { level: 1, name: t('onboarding.pay.title') })).toBeVisible();
      requirePersistence(page);
      await page.reload();
      await app.ready();
      await page.getByRole('button', { name: exact(t('onboarding.back')) }).click();
      await expect(page.getByRole('textbox', { name: t('onboarding.billing.hourRate') })).toHaveValue(`300${mark}50`);
    });

    test('profile: the name is saved when you leave the field; the character opens the editor', async ({ page, app, t }) => {
      await app.seedEmpty();
      await app.go('settings');
      const name = page.getByRole('textbox', { name: exact(t('settings.profile.name')) });
      await name.fill('Selin Aksoy');
      await name.blur();
      await app.go('today');
      await app.go('settings');
      await expect(name).toHaveValue('Selin Aksoy');

      await page.getByRole('button', { name: exact(t('avatar.edit')) }).click();
      await expect(page).toHaveURL(/\/avatar\?teacher=1/);
      await expect(app.sheet).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(app.sheet).toHaveCount(0);
      await expect(name).toHaveValue('Selin Aksoy');
    });

    test('reminders: lead time and the after-class switch', async ({ page, app, t }) => {
      await app.seedEmpty();
      await app.go('settings');
      const group = page.getByRole('radiogroup', { name: exact(t('reminders.settings.before')) });
      await expect(group).toBeVisible();
      await expect(group.getByRole('radio', { name: has(lang === 'en' ? '10m' : '10 dk') })).toBeChecked(); // default: 10 minutes
      const off = group.getByRole('radio', { name: exact(t('reminders.settings.off')) });
      await off.locator('xpath=ancestor::label').click(); // the tile, not the covered radio: clears a phone's tab bar
      await expect(off).toBeChecked();
      const after = page.getByRole('switch', { name: exact(t('reminders.settings.checkIn')) });
      await expect(after).toBeChecked();
      await after.click();
      await expect(after).not.toBeChecked();
      await after.click();
      await expect(after).toBeChecked();
    });

    test('reminders: blocking notifications still delivers the test reminder as an in-app banner', async ({ page, app, t }) => {
      // Headless Firefox/WebKit never answer the permission prompt: answer it like a user pressing "Block".
      await page.addInitScript(() => 'Notification' in window && Object.assign(Notification, { requestPermission: async () => 'denied' }));
      await app.seedEmpty();
      await app.go('settings');
      await page.getByRole('button', { name: has(t('reminders.settings.test')) }).click();
      await expect(page.getByText(t('reminders.settings.deniedWeb')).or(page.getByText(t('reminders.settings.unsupported')))).toBeVisible(); // iOS WebKit has no Notification API at all
      await expect(page.getByRole('button', { name: exact(t('reminders.settings.allow')) })).toHaveCount(0);
      const banner = page.getByRole('alert').filter({ hasText: t('reminders.test.title') });
      await expect(banner).toBeVisible({ timeout: 15_000 });
      await expect(banner).toContainText(t('reminders.test.body'));
      await expect(page.getByText(t('reminders.settings.testSent'))).toBeVisible();
      await banner.getByRole('button', { name: exact(t('common.actions.close')) }).click();
      await expect(banner).toHaveCount(0);
    });

    test('reminders: with notifications allowed the section stops asking and the test reminder still shows in the focused app', async ({ page, app, t, context, browserName }) => {
      test.skip(browserName !== 'chromium', 'only Chromium can grant the notification permission up front');
      await app.seedEmpty();
      await context.grantPermissions(['notifications']);
      await app.go('settings');
      await expect(page.getByRole('heading', { level: 2, name: t('reminders.settings.title') })).toBeVisible();
      await expect(page.getByRole('button', { name: exact(t('reminders.settings.allow')) })).toHaveCount(0);
      await page.getByRole('button', { name: has(t('reminders.settings.test')) }).click();
      await expect(page.getByRole('alert').filter({ hasText: t('reminders.test.title') })).toBeVisible({ timeout: 15_000 });
    });

    test('backup: export downloads a snapshot of everything; restore previews and merges it', async ({ page, app, t, newDevice }) => {
      await app.seedSample();
      await app.go('settings');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: has(t('settings.backup.export')) }).click()]);
      expect(download.suggestedFilename()).toBe('lessonbook-backup-2026-12-04.json');
      const text = readFileSync(await download.path(), 'utf8');
      const snap = JSON.parse(text) as { format: string; deviceName: string; version: number; tables: Record<string, { deleted: number }[]> };
      expect(snap.format).toBe('lessonbook-sync');
      expect(snap.tables.students.filter((r) => r.deleted === 0)).toHaveLength(6);
      expect(snap.tables.groups.filter((r) => r.deleted === 0)).toHaveLength(2);
      expect(snap.tables.lessons.length).toBeGreaterThan(20);
      const rows = Object.values(snap.tables).reduce((n, r) => n + r.length, 0);

      // A second, empty device restores that file: preview count first, then merge.
      const { page: p2 } = await newDevice();
      const app2 = new App(p2, t, lang, app.isPhone);
      await app2.seedEmpty();
      await app2.go('settings');
      await p2.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
      await expect(p2.getByText(t('settings.backup.confirm', { count: rows, device: snap.deviceName }))).toBeVisible();
      await p2.getByRole('button', { name: exact(t('settings.backup.merge')) }).click();
      await expect(p2.getByText(t('settings.backup.done', { count: rows }))).toBeVisible();
      await app2.go('students');
      await expect(p2.getByRole('link', { name: has('Defne Arslan') }).first()).toBeVisible();
      await expect(p2.getByRole('link', { name: has('Noah Johnson') }).first()).toBeVisible();

      // Restoring the same file again changes nothing.
      await app2.go('settings');
      await p2.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
      await expect(p2.getByText(t('settings.backup.nothing'))).toBeVisible();
      await p2.getByRole('button', { name: exact(t('common.actions.done')) }).click();
      await expect(p2.getByText(t('settings.backup.nothing'))).toHaveCount(0);
    });

    test('backup: a foreign backup file is previewed with its device name; cancel changes nothing; garbage is refused', async ({ page, app, t }) => {
      await app.seedEmpty();
      await app.go('settings');
      const input = page.locator('input[type=file]');
      await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
      await expect(page.getByText(t('settings.backup.notBackup'))).toBeVisible();

      const teacherRows = Object.values(JSON.parse(snapshotJson(TEACHER)).tables as Record<string, unknown[]>).reduce((n, r) => n + r.length, 0);
      await input.setInputFiles({ name: 'teacher.json', mimeType: 'application/json', buffer: Buffer.from(snapshotJson(TEACHER)) });
      await expect(page.getByText(has('Fixture phone'))).toBeVisible();
      await page.getByRole('button', { name: exact(t('common.actions.cancel')) }).click();
      await app.go('students');
      await expect(page.getByRole('link', { name: has('Ece Şahin') })).toHaveCount(0);

      await app.go('settings');
      await input.setInputFiles({ name: 'teacher.json', mimeType: 'application/json', buffer: Buffer.from(snapshotJson(TEACHER)) });
      await page.getByRole('button', { name: exact(t('settings.backup.merge')) }).click();
      await expect(page.getByText(t('settings.backup.done', { count: teacherRows }))).toBeVisible();
      await app.go('students');
      await expect(page.getByRole('link', { name: has('Ece Şahin') }).first()).toBeVisible();
      await expect(page.getByRole('link', { name: has('Ali Çelik') }).first()).toBeVisible();
    });

    test('sample data: add, the button becomes Remove, remove keeps your own students, add again', async ({ page, app, t }) => {
      await app.seedEmpty();
      await app.restore(TEACHER);
      const ask = page.locator('dialog[role="alertdialog"][open]');
      const add = page.getByRole('button', { name: exact(t('settings.sample.load')) });
      const remove = page.getByRole('button', { name: exact(t('settings.sample.remove')) });
      const defne = page.getByRole('link', { name: has('Defne Arslan') });
      const ece = page.getByRole('link', { name: has('Ece Şahin') });

      await add.click(); // there is real data: asks first
      await ask.getByRole('button', { name: exact(t('settings.sample.load')) }).click();
      await expect(remove).toBeVisible();
      await expect(add).toHaveCount(0); // no second copy to add
      await app.go('students');
      await expect(defne.first()).toBeVisible();
      await expect(ece.first()).toBeVisible();

      await app.go('settings');
      await remove.click();
      await ask.getByRole('button', { name: exact(t('common.actions.cancel')) }).click();
      await expect(ask).toHaveCount(0); // the closing dialog holds a second "Remove sample data" button until its exit ends
      await expect(remove).toBeVisible();
      await remove.click();
      await ask.getByRole('button', { name: exact(t('settings.sample.remove')) }).click();
      await expect(add).toBeVisible();
      await expect(remove).toHaveCount(0);
      await app.go('students');
      await expect(defne).toHaveCount(0);
      await expect(ece.first()).toBeVisible();

      await app.go('settings');
      await add.click();
      await ask.getByRole('button', { name: exact(t('settings.sample.load')) }).click();
      await expect(remove).toBeVisible();
    });

    test('install: Chromium prompt; one click from the sidebar or header; Today hint snoozes; Settings keeps the row', async ({ page, app, t }) => {
      await app.seedSample();
      await app.go('settings');
      const title = page.getByRole('main').getByText(exact(t('common.install.title')));
      await expect(title).toHaveCount(0); // nothing to install on a browser that did not offer it
      await expect(page.getByRole('button', { name: exact(t('common.install.title')) })).toHaveCount(0);

      await offerInstall(page);
      await expect(title).toBeVisible();
      const install = page.getByRole('main').getByRole('button', { name: exact(t('common.install.action')) });

      // After the first logged lesson (the sample has some) Today shows the same card, with "Not now".
      await app.go('today');
      const hint = page.getByRole('main').getByText(exact(t('common.install.title')));
      await expect(hint).toBeVisible();
      await page.getByRole('button', { name: exact(t('common.install.later')) }).click();
      await expect(hint).toHaveCount(0);
      await app.go('settings');
      await expect(title).toBeVisible(); // Settings keeps offering it
      expect(await page.evaluate(() => (Number(localStorage.getItem('install_hint_until')) - Date.now()) / 864e5)).toBeGreaterThan(13); // snoozed for 14 days (the page's frozen clock), not for good

      await install.click();
      expect(await prompted(page)).toBe(1);
      await expect(title).toHaveCount(0); // the one-shot event is spent
    });

    test('install: a persistent entry (sidebar, or the Today header on phones) installs in one click', async ({ page, app, t, isPhone }) => {
      await app.seedEmpty();
      await offerInstall(page);
      if (isPhone) await app.go('today');
      await page.getByRole('button', { name: exact(t('common.install.title')) }).first().click();
      expect(await prompted(page)).toBe(1);
      await expect(page.getByRole('button', { name: exact(t('common.install.title')) })).toHaveCount(0);
    });

    test('install: the Today hint is not shown on a first visit without lessons', async ({ page, app, t }) => {
      await app.seedEmpty();
      await offerInstall(page);
      await expect(page.getByRole('main').getByText(exact(t('common.install.title')))).toHaveCount(0);
    });

    test('install: the app being installed hides the row', async ({ page, app, t }) => {
      await app.seedEmpty();
      await app.go('settings');
      await offerInstall(page);
      const title = page.getByRole('main').getByText(exact(t('common.install.title')));
      await expect(title).toBeVisible();
      await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
      await expect(title).toHaveCount(0);
    });

    test('about: privacy and terms open the bilingual pages under the base path', async ({ page, app, t, context }) => {
      await app.seedEmpty();
      await app.go('settings');
      for (const [key, h1en, h1tr] of [
        ['settings.about.policy', 'Privacy Policy', 'Gizlilik Politikası'],
        ['settings.about.terms', 'Terms of Service', 'Kullanım Koşulları'],
      ] as const) {
        const link = page.getByRole('link', { name: has(t(key)) });
        const href = await link.getAttribute('href');
        expect(href).toMatch(/^\/lessonbook\/(privacy|terms)\/$/);
        await expect(link).toHaveAttribute('target', '_blank');
        const [popup] = await Promise.all([context.waitForEvent('page'), link.click()]);
        await popup.waitForLoadState();
        expect(new URL(popup.url()).pathname).toBe(href);
        await expect(popup.getByRole('heading', { level: 1, name: h1en })).toBeVisible();
        await expect(popup.getByRole('heading', { level: 1, name: h1tr })).toBeVisible();
        await popup.close();
      }
      await expect(page.getByRole('link', { name: has(t('settings.about.source')) })).toHaveAttribute('href', /github\.com\/dodoflix\/lessonbook/);
      await expect(page.getByText(/Lessonbook \d+\.\d+\.\d+/)).toBeVisible();
    });
  });
}

test.describe('install on iOS Safari', () => {
  test.use({ userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1' });

  test('shows Share → Add to Home Screen instead of a button', async ({ page, app, t }) => {
    await app.seedEmpty();
    await app.go('settings');
    await expect(page.getByRole('main').getByText(exact(t('common.install.title')))).toBeVisible();
    await expect(page.getByText(t('common.install.ios'))).toBeVisible();
    await expect(page.getByRole('button', { name: exact(t('common.install.action')) })).toHaveCount(0);
  });
});
