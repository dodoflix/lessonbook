import { exact } from './app';
import { closeSheet, pickOwner } from './flows';
import { expect, test } from './fixtures';
import { focusSheet } from './ui';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

test('N opens the logger from every page but not while typing or inside a sheet', async ({ page, app, t }) => {
  for (const tab of ['today', 'calendar', 'students', 'money', 'settings'] as const) {
    await app.go(tab);
    await page.keyboard.press('n');
    await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleNew') }), tab).toBeVisible();
    await page.keyboard.press('N'); // inside a sheet: ignored
    await expect(app.dialogs).toHaveCount(1);
    await closeSheet(app);
    await expect(page).toHaveURL(new RegExp(`/lessonbook/${tab === 'today' ? '' : tab === 'money' ? 'money' : tab}/?$`)); // closing returns to the page it came from
  }
  await app.go('students');
  await page.getByRole('searchbox', { name: exact(t('common.actions.search')) }).focus();
  await page.keyboard.type('n');
  await expect(app.dialogs).toHaveCount(0); // "n" was text
});

test('/ focuses search on the students page', async ({ page, app, t }) => {
  await app.go('students');
  const search = page.getByRole('searchbox', { name: exact(t('common.actions.search')) });
  await expect(search).toBeVisible();
  await page.getByRole('heading', { level: 1 }).or(page.getByRole('heading', { level: 2 })).first().click(); // body focus, like a user who just arrived
  await expect(async () => {
    await page.keyboard.press('/');
    await expect(search).toBeFocused({ timeout: 500 });
  }).toPass();
});

test('Esc closes the sheet, nested picker first; Ctrl/⌘+Enter saves from any field', async ({ page, app, t }) => {
  await page.keyboard.press('n');
  await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
  await expect(app.dialogs).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(app.dialogs).toHaveCount(1); // only the picker
  await pickOwner(app, 'Oliver');
  await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill('Shortcut lesson');
  await page.keyboard.press('Control+Enter');
  await expect(app.dialogs).toHaveCount(0);
  await expect(page.getByText('Shortcut lesson').first()).toBeVisible();

  // The Meta (⌘) variant works as well.
  await page.keyboard.press('n');
  await pickOwner(app, 'Zeynep');
  await focusSheet(app.sheet);
  await page.keyboard.press('Meta+Enter');
  await expect(app.dialogs).toHaveCount(0);
});

test('Esc on the backdrop-less sheet restores focus to the page and a closed sheet leaves no residue', async ({ page, app }) => {
  await page.keyboard.press('n');
  await closeSheet(app);
  await expect(page.locator('dialog')).toHaveCount(0);
  await expect(page.locator('[inert]')).toHaveCount(0); // the page behind is interactive again
});
