import type { Page } from '@playwright/test';

import { App, exact, has } from './app';
import { expect, requirePersistence, test } from './fixtures';
import type { FakeGoogle } from './google';
import type { Lang, T } from './i18n';
import { snapshotJson, TEACHER } from './snapshot';

const LOCALES: [Lang, string][] = [['en', 'en-US'], ['tr', 'tr-TR']];
const PIN = '4821';

const button = (scope: Page | ReturnType<Page['locator']>, name: string) => scope.getByRole('button', { name: exact(name) });
const openErase = (page: Page, t: T) => button(page, t('settings.erase.open')).click();
const wordField = (app: App) => app.sheet.getByRole('textbox', { name: exact(app.t('settings.erase.word.label', { word: app.t('settings.erase.word.value') })) });
const student = (page: Page, name: string) => page.getByRole('link', { name: has(name) }).first();
const welcome = (page: Page, t: T) => page.getByRole('heading', { level: 1, name: t('onboarding.welcome.title') });

async function connect(page: Page, app: App, t: T) {
  await app.go('settings');
  await page.getByRole('button', { name: has(t('settings.sync.connect')) }).click();
  await expect(page.getByText(exact(t('settings.sync.connected')))).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('main').getByText(t('settings.sync.lastSynced', { ago: t('settings.sync.ago.now') }), { exact: true })).toBeVisible();
}

/** Second device: joins an account that has data through onboarding. */
async function join(page: Page, t: T) {
  await page.goto('');
  await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
  await page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
  await expect(page.getByRole('heading', { level: 1, name: t('onboarding.finish.backTitle') })).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: t('onboarding.finish.start') }).click();
}

/** Settings → Delete data → (choice) → typed word → erase. */
async function erase(app: App, scope: 'device' | 'all', word = app.t('settings.erase.word.value')) {
  const { page, t } = app;
  await app.go('settings');
  await openErase(page, t);
  if (scope === 'all') await button(app.sheet, t('settings.erase.all.choose')).click();
  else if (await button(app.sheet, t('settings.erase.device.choose')).isVisible()) await button(app.sheet, t('settings.erase.device.choose')).click();
  await wordField(app).fill(word);
  await button(app.sheet, t(`settings.erase.${scope}.action`)).click();
}

const marker = (google: FakeGoogle) => google.byName('lessonbook-wiped');

for (const [lang, locale] of LOCALES) {
  test.describe(`erase data (${lang})`, () => {
    test.use({ locale });

    test('the erase button stays disabled until the confirmation word is typed (any case, either i in Turkish)', async ({ page, app, t }) => {
      await app.seedSample();
      await app.go('settings');
      await openErase(page, t);
      const action = button(app.sheet, t('settings.erase.device.action'));
      await expect(app.sheet).toContainText(t('settings.erase.cannotUndo'));
      await expect(app.sheet).toContainText(t('settings.erase.device.afterLocal')); // not connected: no other copy
      await expect(action).toBeDisabled();
      const field = wordField(app);
      const word = t('settings.erase.word.value');
      for (const wrong of ['', 'x', word.slice(0, -1), `${word}${word}`, `${word} now`]) {
        await field.fill(wrong);
        await expect(action).toBeDisabled();
      }
      const right = lang === 'tr' ? ['sil', 'SİL', 'SIL', 'sıl'] : ['delete', 'DELETE', ' Delete '];
      for (const ok of right) {
        await field.fill(ok);
        await expect(action).toBeEnabled();
      }
      await field.fill('nope');
      await expect(action).toBeDisabled();
      // Cancelling keeps everything.
      await button(app.sheet, t('common.actions.cancel')).click();
      await expect(app.dialogs).toHaveCount(0);
      await app.go('students');
      await expect(student(page, 'Defne Arslan')).toBeVisible();
    });

    test('erase this device: a backup can be exported first, then onboarding starts empty, also after another reload', async ({ page, app, t }) => {
      await app.seedSample();
      requirePersistence(page);
      await app.go('settings');
      await openErase(page, t);
      const download = page.waitForEvent('download');
      await button(app.sheet, t('settings.erase.backup')).click();
      expect((await download).suggestedFilename()).toMatch(/^lessonbook-backup-.*\.json$/);
      await expect(button(app.sheet, t('settings.erase.backupDone'))).toBeVisible();
      await wordField(app).fill(t('settings.erase.word.value').toLowerCase());
      await button(app.sheet, t('settings.erase.device.action')).click();

      await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });
      await app.ready();
      await page.reload();
      await app.ready();
      await expect(welcome(page, t)).toBeVisible(); // still a fresh install: nothing came back

      await app.seedEmpty();
      await app.go('students');
      await expect(student(page, 'Defne Arslan')).toHaveCount(0);
      await app.go('settings');
      await expect(page.getByRole('main').getByText(t('settings.sync.local'), { exact: true })).toBeVisible();
    });

    test('the earnings PIN is asked too: a wrong PIN erases nothing', async ({ page, app, t }) => {
      await app.seedSample();
      requirePersistence(page);
      await app.go('settings');
      await page.getByRole('switch', { name: t('privacy.toggle') }).click();
      await page.getByLabel(t('privacy.new'), { exact: true }).fill(PIN);
      await page.getByLabel(t('privacy.again'), { exact: true }).fill(PIN);
      await button(page, t('privacy.setup.action')).click();
      await expect(page.getByRole('switch', { name: t('privacy.toggle') })).toBeChecked();

      await openErase(page, t);
      await wordField(app).fill(t('settings.erase.word.value'));
      await button(app.sheet, t('settings.erase.device.action')).click();
      const pin = app.dialogs.last();
      await pin.getByLabel(t('privacy.pin'), { exact: true }).fill('0000');
      await button(pin, t('privacy.verify.action')).click();
      await expect(pin.getByText(t('privacy.wrong'))).toBeVisible();
      await expect(welcome(page, t)).toHaveCount(0);

      await pin.getByLabel(t('privacy.pin'), { exact: true }).fill(PIN);
      await button(pin, t('privacy.verify.action')).click();
      await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });
    });

    test('erase everything: Drive keeps only the erase marker, this device starts empty, the sign-in is gone', async ({ page, app, t, google }) => {
      await app.seedSample();
      requirePersistence(page);
      google.put('lessonbook-other.json', snapshotJson(TEACHER, 'other-device'));
      await connect(page, app, t);
      expect(google.files.size).toBe(2);

      await openErase(page, t);
      await expect(app.sheet).toContainText(t('settings.erase.all.help'));
      await button(app.sheet, t('settings.erase.all.choose')).click();
      await expect(app.sheet).toContainText(t('settings.erase.all.after'));
      const action = button(app.sheet, t('settings.erase.all.action'));
      await wordField(app).fill('nope');
      await expect(action).toBeDisabled();
      await wordField(app).fill(t('settings.erase.word.value'));
      await action.click();

      await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });
      expect([...google.files.values()].map((f) => f.name)).toEqual(['lessonbook-wiped.json']);
      const wipe = JSON.parse(marker(google)[0].content);
      expect(Date.parse(wipe.at)).not.toBeNaN();
      expect(wipe.by).toMatch(/^[0-9a-f]{8}$/);
      expect(google.log.filter((l) => l.startsWith('DELETE'))).toHaveLength(2);

      await app.seedEmpty();
      await app.go('settings');
      await expect(page.getByRole('main').getByText(t('settings.sync.local'), { exact: true })).toBeVisible(); // signed out
    });

    test.describe('Drive unreachable', () => {
      // The injected offline fault: Chromium logs the net error, Firefox reports it as a blocked cross-origin request.
      test.use({ allowedErrors: [/ERR_INTERNET_DISCONNECTED|Cross-Origin Request Blocked.*googleapis\.com.*CORS request did not succeed/] });

      test('a failing Drive erase keeps everything: nothing deleted here, nothing lost, and trying again works', async ({ page, app, t, google }) => {
        await app.seedSample();
        requirePersistence(page);
        await connect(page, app, t);
        await openErase(page, t);
        await button(app.sheet, t('settings.erase.all.choose')).click();
        await wordField(app).fill(t('settings.erase.word.value'));
        google.fault = 'offline';
        await button(app.sheet, t('settings.erase.all.action')).click();
        await expect(app.sheet.getByRole('alert')).toContainText(t('settings.sync.errors.offline.message'));
        await expect(welcome(page, t)).toHaveCount(0);
        expect(google.byName('lessonbook-wiped')).toHaveLength(0);
        expect(google.byName('lessonbook-')).toHaveLength(1); // our own file is still there

        google.fault = null;
        await button(app.sheet, t('settings.erase.all.action')).click();
        await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });
        expect([...google.files.values()].map((f) => f.name)).toEqual(['lessonbook-wiped.json']);
      });
    });

    test('another device is told, never erased: keep and upload again brings its data back to Drive', async ({ page, app, t, lang, isPhone, google, newDevice }) => {
      test.slow();
      await app.seedSample();
      requirePersistence(page);
      await connect(page, app, t);

      const { page: p2 } = await newDevice();
      const b = new App(p2, t, lang, isPhone);
      await join(p2, t);
      await b.expectShell();
      await b.go('settings');
      await expect(p2.getByText(exact(t('settings.sync.connected')))).toBeVisible();

      await erase(app, 'all');
      await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });

      // B syncs: it is stopped and asks. Its data is untouched.
      await button(p2, t('settings.sync.syncNow')).click();
      await expect(b.sheet).toContainText(t('settings.erase.wiped.body'));
      await expect(b.sheet).toContainText(t('settings.erase.wiped.title'));
      await p2.keyboard.press('Escape');
      await expect(b.dialogs).toHaveCount(0);
      const inline = p2.getByRole('main');
      await expect(inline.getByText(t('settings.erase.wiped.body'), { exact: true })).toBeVisible();
      await expect(inline.getByText(t('settings.sync.errors.wiped.message'), { exact: true })).toBeVisible();
      await b.go('students');
      await expect(student(p2, 'Defne Arslan')).toBeVisible();
      expect(google.byName('lessonbook-').map((f) => f.name)).toEqual(['lessonbook-wiped.json']); // B did not upload

      await b.go('settings');
      await button(inline, t('settings.erase.wiped.keep')).click();
      await expect(inline.getByText(t('settings.erase.wiped.body'), { exact: true })).toHaveCount(0);
      await expect.poll(() => google.byName('lessonbook-').map((f) => f.name).sort()).toHaveLength(1);
      const [file] = google.byName('lessonbook-');
      expect(file.name).not.toBe('lessonbook-wiped.json');
      expect(JSON.parse(file.content).tables.students.filter((r: { deleted: number }) => r.deleted === 0).length).toBeGreaterThan(5);
    });

    test('another device can choose to erase too, with the same strong confirmation', async ({ page, app, t, lang, isPhone, google, newDevice }) => {
      test.slow();
      await app.seedSample();
      requirePersistence(page);
      await connect(page, app, t);
      const { page: p2 } = await newDevice();
      const b = new App(p2, t, lang, isPhone);
      await join(p2, t);
      await b.expectShell();
      await b.go('settings');

      await erase(app, 'all');
      await expect(welcome(page, t)).toBeVisible({ timeout: 20_000 });
      await button(p2, t('settings.sync.syncNow')).click();
      await expect(b.sheet).toContainText(t('settings.erase.wiped.body'));
      await button(b.sheet, t('settings.erase.wiped.erase')).click();

      const confirmSheet = b.dialogs.last();
      await expect(confirmSheet).toContainText(t('settings.erase.wiped.after'));
      const action = button(confirmSheet, t('settings.erase.device.action'));
      await expect(action).toBeDisabled();
      await confirmSheet.getByRole('textbox').fill(t('settings.erase.word.value'));
      await action.click();
      await expect(welcome(p2, t)).toBeVisible({ timeout: 20_000 });
      expect(google.byName('lessonbook-').map((f) => f.name)).toEqual(['lessonbook-wiped.json']);
    });
  });
}
