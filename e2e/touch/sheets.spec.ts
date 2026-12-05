// Touch: sheets (modal routes) never leak taps, never raise the keyboard on open, and never open too short to use.
import { exact, has } from '../app';
import { pickOwner } from '../flows';
import { expect, test } from '../fixtures';
import { settle } from '../quality';
import { box, centre, closeButton, doubleTapAt, drag, firstStudentId, hitAt, historyLength, isTextEntryFocused, route, tap, tapAt, tapLog } from '../touch';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

for (const gap of [0, 60, 250]) {
  test(`double tap on Log lesson (${gap} ms apart) opens one sheet, one history entry, and X closes it`, async ({ page, app, t }) => {
    const link = page.getByRole('link', { name: exact(t('common.logLesson')) }).first();
    const before = await historyLength(page);
    const p = await centre(link);
    expect((await hitAt(page, p, link)).ok).toBe(true);
    await doubleTapAt(page, p, gap);
    await expect(app.dialogs).toHaveCount(1);
    await page.waitForTimeout(900); // a late second open or a re-push would show up now
    expect(await historyLength(page), 'history entries added').toBe(before + 1);
    await expect(app.dialogs).toHaveCount(1);
    await expect.poll(() => route(page)).toBe('/log');

    await tap(closeButton(app));
    await expect(app.dialogs, 'no dialog[open] left after X').toHaveCount(0);
    await expect.poll(() => route(page)).toBe('/');
    // Nothing keeps swallowing touches afterwards: the tab bar works (a short shield right after a close is fine).
    await expect(async () => {
      await tap(app.tab('calendar'));
      await expect.poll(() => route(page), { timeout: 1500 }).toBe('/calendar');
    }).toPass({ timeout: 8000 });
  });
}

for (const gap of [50, 150]) {
  test(`double tap on Save (${gap} ms apart) saves once and stays on the page`, async ({ page, app, t }) => {
    await tapLog(app);
    await pickOwner(app, 'Noah');
    const topic = `Double ${gap}`;
    await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill(topic);
    const save = app.sheet.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeEnabled();
    const open = await historyLength(page);
    const p = await centre(save);
    expect((await hitAt(page, p, save)).ok).toBe(true);
    await doubleTapAt(page, p, gap);
    await expect(app.dialogs).toHaveCount(0);
    await page.waitForTimeout(900); // the second touch must not fall through to whatever lies under Save
    expect(route(page), 'second tap fell through to another page').toBe('/');
    expect(await historyLength(page)).toBe(open);
    await expect(page.getByText(topic, { exact: true })).toHaveCount(1);
  });
}

test('the backdrop closes the sheet; a tap on the sheet edge does not', async ({ page, app }) => {
  await tapLog(app);
  const b = await box(app.sheet);
  const edge = { x: b.x + 20, y: b.y + b.height - 6 };
  await tapAt(page, edge, app.sheet);
  await page.waitForTimeout(500);
  await expect(app.dialogs, 'a tap on the sheet bottom edge must not close it').toHaveCount(1);

  await page.touchscreen.tap(6, 6); // outside the sheet: top-left corner is always backdrop
  await expect(app.dialogs).toHaveCount(0);
  await expect.poll(() => route(page)).toBe('/');
});

test('choosing a picker option closes only the picker', async ({ page, app, t }) => {
  await tapLog(app);
  await tap(app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }));
  await expect(app.dialogs).toHaveCount(2);
  await tap(app.dialogs.last().getByRole('option').first());
  await expect(app.dialogs).toHaveCount(1);
  await expect.poll(() => route(page)).toBe('/log');
  await expect(app.sheet.getByRole('button', { name: has(t('capture.owner.change')) }).or(app.sheet.getByRole('button', { name: exact(t('common.actions.save')) }))).toBeVisible();
});

test.describe('phone sheet gestures', () => {
  test.beforeEach(async ({ isPhone, browserName }) => {
    test.skip(!isPhone, 'phone portrait only: bottom sheets');
    test.skip(browserName !== 'chromium', 'touch swipes need CDP (Chromium)');
  });

  test('swiping down on the grab handle closes the sheet', async ({ page, app }) => {
    await tapLog(app);
    const handle = app.sheet.locator('[data-sheet-handle]');
    await expect(handle).toBeVisible();
    const from = await centre(handle);
    expect((await hitAt(page, from, handle)).ok).toBe(true);
    expect(await drag(page, from, { x: from.x, y: from.y + 360 })).toBe(true);
    await expect(app.dialogs).toHaveCount(0);
    await expect.poll(() => route(page)).toBe('/');
  });

  test('a short, slow pull on the handle springs back instead of closing', async ({ page, app }) => {
    await tapLog(app);
    const from = await centre(app.sheet.locator('[data-sheet-handle]'));
    await drag(page, from, { x: from.x, y: from.y + 30 }, 30);
    await page.waitForTimeout(500);
    await expect(app.dialogs).toHaveCount(1);
  });

  test('swiping inside a scrolled body scrolls it and never closes the sheet', async ({ page, app }) => {
    await app.open('student-form');
    await expect(app.sheet).toBeVisible();
    const body = app.sheet.locator(':scope > [class*="_body_"]');
    const scrollable = await body.evaluate((e) => {
      e.scrollTop = 0;
      return e.scrollHeight > e.clientHeight + 40;
    });
    test.skip(!scrollable, 'form fits without scrolling on this screen');
    await body.evaluate((e) => (e.scrollTop = 40));
    const c = await centre(body);
    await drag(page, { x: c.x, y: c.y - 100 }, { x: c.x, y: c.y + 200 });
    await page.waitForTimeout(500);
    await expect(app.dialogs).toHaveCount(1);
  });
});

const SHEETS = (id: string, t: (k: string) => string) =>
  [
    { path: 'log', save: t('common.actions.save') },
    { path: `payment?studentId=${id}`, save: t('common.actions.save') },
    { path: 'student-form', save: t('common.actions.save') },
    { path: 'group-form', save: t('common.actions.save') },
    { path: 'avatar?teacher=1' },
    { path: `report/${id}` },
  ] as { path: string; save?: string }[];

test('opening any sheet does not raise the keyboard (no text input is focused)', async ({ page, app, t }) => {
  const id = await firstStudentId(app);
  for (const { path } of SHEETS(id, t)) {
    await app.open(path);
    await expect(app.sheet, path).toBeVisible();
    await settle(page);
    await page.waitForTimeout(400); // focus may be applied late; a keyboard that pops after the open is the bug
    expect(await isTextEntryFocused(page), `${path}: focus must not start in a text field on touch`).toBe(false);
  }
});

test.describe('with the keyboard up (viewport shrunk to 420 px)', () => {
  test.beforeEach(async ({ isPhone }) => {
    test.skip(!isPhone, 'phone portrait only');
  });

  test('header, primary action and first field stay on screen and the sheet is not squashed', async ({ page, app, t }) => {
    const id = await firstStudentId(app);
    const vp = page.viewportSize()!;
    await page.setViewportSize({ width: vp.width, height: 420 });
    for (const { path, save } of SHEETS(id, t)) {
      await app.open(path);
      await expect(app.sheet, path).toBeVisible();
      await settle(page);
      await expect(app.sheet.locator('header'), `${path}: header`).toBeInViewport({ ratio: 1 });
      await expect(closeButton(app), `${path}: close`).toBeInViewport({ ratio: 1 });
      if (save) await expect(app.sheet.getByRole('button', { name: exact(save) }), `${path}: primary action`).toBeInViewport({ ratio: 1 });
      await expect(app.sheet.locator(':scope > [class*="_body_"]').locator('input:not([type=hidden]), textarea, select, button').first(), `${path}: first control`).toBeInViewport({ ratio: 1 });
      const b = await box(app.sheet);
      expect(b.height, `${path}: sheet height`).toBeGreaterThanOrEqual(420 * 0.5 - 1);
      expect(b.y + b.height, `${path}: sheet bottom`).toBeLessThanOrEqual(420 + 1);
    }
  });
});
