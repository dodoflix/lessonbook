// Touch: sheets (modal routes) never leak taps, never raise the keyboard on open, and never open too short to use.
import type { Locator } from '@playwright/test';

import { exact, has } from '../app';
import { pickOwner } from '../flows';
import { expect, test } from '../fixtures';
import { settle } from '../quality';
import { box, centre, closeButton, doubleTapAt, drag, firstStudentId, hitAt, historyIndex, historyLength, installKeyboard, isTextEntryFocused, recordTouches, route, secondTouchLate, setKeyboard, tap, tapAt, tapClose, tapLog } from '../touch';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

/** A second touch later than this after the sheet opened is not a double tap: the sheet's tap-through window is 400 ms. */
const LATE_TAP_MS = 350;

for (const gap of [0, 60, 250]) {
  test(`double tap on Log lesson (${gap} ms apart) opens one sheet, one history entry, and X closes it`, async ({ page, app, t }) => {
    const link = page.getByRole('link', { name: exact(t('common.logLesson')) }).first();
    // The kit ignores a backdrop tap in the first 400 ms after a sheet opens (the tail of a double tap). On a loaded runner the
    // touches themselves arrive late (a nominal 250 ms gap became 700 ms), and a tap that late is a real dismissal. Repeat the
    // gesture until the second touch came in time; the assertions below are never relaxed.
    let before = 0;
    for (let attempt = 0; ; attempt++) {
      if (attempt) await app.open('');
      before = await historyIndex(page);
      await recordTouches(page);
      const p = await centre(link);
      expect((await hitAt(page, p, link)).ok).toBe(true);
      await doubleTapAt(page, p, gap);
      if (!(await secondTouchLate(page, LATE_TAP_MS))) break;
      expect(attempt, 'the runner never delivered the second touch in time').toBeLessThan(8);
      test.slow(); // each retry costs a page load; the first one gets a longer budget, a run that needs none keeps 45 s
      // Let a dismissal (exit animation, then history.back) finish, close the sheet if it survived, and start over.
      await page.waitForTimeout(700);
      if (await app.dialogs.count()) await tapClose(app);
      await expect(app.dialogs).toHaveCount(0);
      await expect.poll(() => route(page)).toBe('/');
    }
    await expect(app.dialogs).toHaveCount(1);
    await page.waitForTimeout(900); // a late second open or a re-push would show up now
    expect(await historyIndex(page), 'history entries added').toBe(before + 1);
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

/** One name per sheet route, so each tablet check is its own test: a loop over every sheet adds up to more than a loaded runner's 45 s. */
const SHEET_NAMES = ['log', 'payment', 'student-form', 'group-form', 'avatar', 'report'] as const;
const sheetOf = (name: (typeof SHEET_NAMES)[number], id: string, t: (k: string) => string) => SHEETS(id, t).find((s) => s.path.split(/[?/]/)[0] === name)!;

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

// iPad: >= 768 wide gets a centred card, but the pointer is coarse and the keyboard is iOS's (visual viewport only).
test.describe('tablet: centred dialogs', () => {
  test.beforeEach(({ isPhone }) => {
    test.skip(isPhone, 'tablet widths only');
  });

  const KEYBOARD = 380;

  for (const name of SHEET_NAMES) {
    test(`${name}: opens tall enough, inside the screen, with a centred title; the page behind never scrolls`, async ({ page, app, t }) => {
      const id = await firstStudentId(app);
      const vp = page.viewportSize()!;
      const { path, save } = sheetOf(name, id, t);
      await app.open(path);
      await expect(app.sheet, path).toBeVisible();
      await settle(page);
      const b = await box(app.sheet);
      expect(b.y, `${path}: top`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${path}: bottom`).toBeLessThanOrEqual(vp.height);
      expect(b.height, `${path}: not a short strip`).toBeGreaterThanOrEqual(vp.height * 0.5 - 1);
      const title = await box(app.sheet.locator('header > :nth-child(2)'));
      expect(Math.abs(title.x + title.width / 2 - (b.x + b.width / 2)), `${path}: title centred`).toBeLessThanOrEqual(2);
      if (save) await expect(app.sheet.getByRole('button', { name: exact(save) }), `${path}: primary action`).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => (scrollTo(0, 500), scrollY)), `${path}: document scrolled behind the dialog`).toBe(0);
    });
  }

  test('the PIN and Delete data dialogs are whole, tall enough, and reachable with the keyboard up', async ({ page, app, t }) => {
    await installKeyboard(page);
    await app.open('settings');
    const { height: ih } = page.viewportSize()!;
    const check = async (label: string, kb: number) => {
      await expect(app.sheet, label).toBeVisible();
      await setKeyboard(page, kb);
      await settle(page);
      const b = await box(app.sheet);
      expect(b.y, `${label}: top`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${label}: bottom`).toBeLessThanOrEqual(ih - kb + 1);
      expect(b.height, `${label}: sheet height`).toBeGreaterThanOrEqual(Math.min(ih * 0.5, ih - kb - 24) - 1);
      await expect(closeButton(app), `${label}: close`).toBeInViewport({ ratio: 1 });
    };
    await page.getByRole('switch', { name: has(t('privacy.toggle')) }).scrollIntoViewIfNeeded();
    await tap(page.getByRole('switch', { name: has(t('privacy.toggle')) }));
    await check('PIN', 0);
    await check('PIN with keyboard', 380);
    await tap(closeButton(app));
    await expect(app.dialogs).toHaveCount(0);
    await setKeyboard(page, 0);
    const erase = page.getByRole('button', { name: exact(t('settings.erase.open')) });
    await erase.scrollIntoViewIfNeeded();
    await tap(erase);
    await check('Delete data', 0);
    await tap(app.sheet.getByRole('button', { name: exact(t('settings.erase.device.choose')) }));
    await check('Delete data, confirm step with keyboard', 380);
  });

  test('a form that grows (Add details) keeps its card edges still', async ({ page, app, t }) => {
    await app.open('student-form');
    await settle(page);
    const before = await box(app.sheet);
    await tap(app.sheet.getByRole('button', { name: has(t('people.form.more')) }));
    await page.waitForTimeout(400);
    const after = await box(app.sheet);
    expect(after.y, 'top edge jumped').toBeCloseTo(before.y, 0);
    expect(after.height, 'height changed').toBeCloseTo(before.height, 0);
  });

  for (const top of [0, 120]) {
    const where = `with the iOS keyboard up (${KEYBOARD} px${top ? `, Safari panned the page ${top} px` : ''})`;
    // What the keyboard (and the pan) leave: the dialog must sit inside it, at least half the screen or whatever is left.
    const fits = (ih: number) => {
      const visible = { top, bottom: ih - KEYBOARD };
      return async (loc: Locator, label: string, minShare = 0) => {
        const b = await box(loc);
        expect(b.y, `${label}: top`).toBeGreaterThanOrEqual(visible.top - 1);
        expect(b.y + b.height, `${label}: bottom`).toBeLessThanOrEqual(visible.bottom + 1);
        if (minShare) expect(b.height, `${label}: sheet height`).toBeGreaterThanOrEqual(Math.min(ih * 0.5, visible.bottom - visible.top - 24) * minShare - 1);
      };
    };
    for (const name of SHEET_NAMES) {
      test(`${name}: ${where} the dialog fits the visible part and keeps header and primary action reachable`, async ({ page, app, t }) => {
        await installKeyboard(page);
        const id = await firstStudentId(app);
        const inside = fits(page.viewportSize()!.height);
        const { path, save } = sheetOf(name, id, t);
        await app.open(path);
        await expect(app.sheet, path).toBeVisible();
        await setKeyboard(page, KEYBOARD, top);
        await settle(page);
        await inside(app.sheet, path, 1);
        await inside(app.sheet.locator('header'), `${path}: header`);
        await inside(closeButton(app), `${path}: close`);
        if (save) await inside(app.sheet.getByRole('button', { name: exact(save) }), `${path}: primary action`);
        // The body scrolls inside the card (its last child can be reached) instead of the card running under the keyboard.
        const body = app.sheet.locator(':scope > [class*="_body_"]');
        await body.evaluate((e) => (e.scrollTop = e.scrollHeight));
        const last = await box(body.locator(':scope > *').last());
        const bb = await box(body);
        expect(last.y + last.height, `${path}: last item bottom after scrolling`).toBeLessThanOrEqual(bb.y + bb.height + 1);
        expect(last.y + last.height, `${path}: last item reachable`).toBeGreaterThan(bb.y);
      });
    }

    test(`picker: ${where} gets the same treatment`, async ({ page, app, t }) => {
      await installKeyboard(page);
      const inside = fits(page.viewportSize()!.height);
      await app.open('log');
      await setKeyboard(page, KEYBOARD, top);
      await tap(app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }));
      await expect(app.dialogs).toHaveCount(2);
      await settle(page);
      await inside(app.dialogs.last(), 'picker', 1);
    });
  }
});
