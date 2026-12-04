import { expect, test } from './fixtures';

// One tab owns the database (Web Locks): a second tab must not corrupt it, it offers to take over.
test('a second tab shows the other-tab screen and "Use here" takes the database over', async ({ page, context, app, t }) => {
  await app.seedEmpty();
  const second = await context.newPage();
  await second.goto('');
  await expect(second.getByRole('heading', { name: t('ui.otherTab.title') }).or(second.getByText(t('ui.otherTab.title')))).toBeVisible();
  await expect(second.getByRole('button', { name: t('ui.otherTab.action') })).toBeVisible();
  await expect(second.getByRole('link', { name: t('common.tabs.students') })).toHaveCount(0); // no workspace behind it

  await second.getByRole('button', { name: t('ui.otherTab.action') }).click();
  await expect(second.getByRole('button', { name: t('ui.otherTab.action') })).toHaveCount(0);
  // The first tab lost the database and now offers to take it back.
  await expect(page.getByText(t('ui.otherTab.title'))).toBeVisible();
  await page.getByRole('button', { name: t('ui.otherTab.action') }).click();
  await expect(page.getByText(t('ui.otherTab.title'))).toHaveCount(0);
  await expect(second.getByText(t('ui.otherTab.title'))).toBeVisible();
});

test('closing the owning tab frees the database for the waiting one', async ({ page, context, app, t }) => {
  await app.seedEmpty();
  const second = await context.newPage();
  await second.goto('');
  await expect(second.getByRole('button', { name: t('ui.otherTab.action') })).toBeVisible();
  await page.close();
  await expect(second.getByRole('button', { name: t('ui.otherTab.action') })).toHaveCount(0, { timeout: 15_000 });
});
