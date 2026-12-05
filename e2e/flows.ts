// Multi-step UI flows shared by specs. They only use roles and visible labels.
import { type Locator, expect } from '@playwright/test';

import { type App, exact, has } from './app';

/** Open the lesson logger the way this viewport does it: the N shortcut on desktop, the centre button on phones. */
export async function openLog(app: App) {
  const { page, t } = app;
  if (app.isPhone) await page.getByRole('link', { name: exact(t('common.logLesson')) }).click();
  else await page.keyboard.press('n');
  await expect(app.sheet).toBeVisible();
}

/** Escape closes the top dialog (a picker, else the sheet); wait for it to leave the DOM. */
export async function closeSheet(app: App) {
  await expect(app.sheet).toBeVisible(); // Esc before the dialog is up would do nothing
  const open = await app.dialogs.count();
  await app.page.keyboard.press('Escape');
  // An open native date/time popup takes the first Esc for itself: press again.
  const gone = await expect(app.dialogs).toHaveCount(open - 1, { timeout: 1500 }).then(() => true, () => false);
  if (!gone) {
    await app.page.keyboard.press('Escape');
    await expect(app.dialogs).toHaveCount(open - 1);
  }
}

/** Primary action of the open sheet (Save) and wait for the sheet to go. */
export async function saveSheet(app: App, label = app.t('common.actions.save')) {
  await app.sheet.getByRole('button', { name: exact(label) }).click();
  await expect(app.sheet).toHaveCount(0);
}

/** In the owner picker: find a student/group by name via search (diacritic-insensitive) and choose them. */
export async function pickOwner(app: App, query: string, name = query) {
  const { page, t } = app;
  await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
  const picker = page.locator('dialog[open]').last();
  await picker.getByRole('combobox').fill(query);
  await picker.getByRole('option', { name: has(name) }).first().click();
  await expect(app.sheet.getByRole('button', { name: has(name), description: t('capture.owner.change') })).toBeVisible();
}

/** Log a lesson for `who` with defaults (Today, 1h, done): the "2 taps after choosing". */
export async function quickLog(app: App, who: string) {
  await openLog(app);
  await pickOwner(app, who);
  await saveSheet(app);
}

/** The Today page's "Today" section and recent list use one row per lesson; this finds one by student/group name. */
export const lessonRow = (app: App, name: string) => app.page.getByRole('button', { name: has(name), description: app.t('capture.today.editA11y', { name }) });

/** Click a destructive trigger and confirm: the kit `confirm()` dialog (role alertdialog) or an in-sheet "are you sure". */
export async function confirmDeletion(app: App, trigger: Locator, confirmLabel: string) {
  await trigger.click();
  const kit = app.page.locator('dialog[role="alertdialog"][open]').getByRole('button', { name: exact(confirmLabel) });
  const inSheet = app.sheet.getByRole('alert').getByRole('button', { name: exact(confirmLabel) });
  await kit.or(inSheet).click();
}

/** Confirm the kit `confirm()` dialog that guards a billing change (the button says "Change", or `label`). */
export async function confirmChange(app: App, label = app.t('money.billing.change')) {
  await app.page.locator('dialog[role="alertdialog"][open]').getByRole('button', { name: exact(label) }).click();
  await expect(app.page.locator('dialog[role="alertdialog"][open]')).toHaveCount(0);
}

/** Click a radio tile without waiting for it to switch (a guarded setting asks first). */
export async function clickRadio(radio: Locator) {
  const tile = radio.locator('xpath=ancestor::label[1]');
  await ((await tile.count()) ? tile : radio).click();
}

/** Switch a billing radio and confirm the dialog that asks first (the app only switches once it is confirmed). */
export async function pickBilling(app: App, radio: Locator) {
  await clickRadio(radio);
  await confirmChange(app);
  await expect(radio).toBeChecked();
}
