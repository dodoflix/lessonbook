import { isMemory, expect, test } from './fixtures';
import { exact } from './app';

// opfs-sahpool is missing or broken in some browsers (Playwright's WebKit build: "unknown transient reason").
// The app must then keep working in memory and say so; losing data on reload is the documented limit.
test('without OPFS the app runs in memory, warns, and never crashes', async ({ page, app, t }) => {
  // Make OPFS unavailable inside the DB worker in every browser: strip getDirectory from its script.
  await page.route('**/assets/db.worker-*.js', async (route) => {
    const res = await route.fetch();
    await route.fulfill({ response: res, body: `delete StorageManager.prototype.getDirectory;\n${await res.text()}` });
  });
  await app.seedEmpty();
  expect(isMemory(page) || (await page.getByText(t('ui.memory')).isVisible())).toBe(true);
  await expect(page.getByText(t('ui.memory'))).toBeVisible();

  // Fully usable meanwhile: add a student through the real UI.
  await app.go('students');
  await page.getByRole('button', { name: exact(t('people.list.addStudent')) }).first().click();
  await page.getByRole('textbox', { name: t('people.form.name') }).fill('Memory Test');
  await page.keyboard.press('Control+Enter');
  await expect(page.getByText('Memory Test').first()).toBeVisible();

  // The warning is text on the screen, not a console error (the fixture fails the test on those).
  await page.reload();
  await app.ready();
  await expect(page.getByRole('heading', { level: 1, name: t('onboarding.welcome.title') })).toBeVisible(); // nothing was saved
});

test('a browser with working OPFS shows no warning', async ({ page, app, t }) => {
  await app.seedEmpty();
  test.skip(isMemory(page), 'this browser has no usable OPFS (see the memory test)');
  await expect(page.getByText(t('ui.memory'))).toHaveCount(0);
});
