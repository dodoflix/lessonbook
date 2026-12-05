// Desktop scrolling, per engine (scroll-desktop-chromium|firefox|webkit) and per window size, on a busy account (`seedBulk`).
// The shell is a fixed viewport: each page scrolls inside its own region, the sidebar never moves, nothing is clipped without a way in.
import type { Locator, Page } from '@playwright/test';

import { type App, exact, has } from './app';
import { expect, test } from './fixtures';
import { esc } from './format';
import { expectControls, settle } from './quality';
import { expectDocumentStill, expectKeyboardScroll, expectScrollable, expectShellStill, wheelAt } from './scroll';
import { pickRadio } from './ui';

test.setTimeout(180_000);

const SIZES = [
  [768, 800],
  [1000, 800],
  [1100, 800],
  [1280, 800],
  [1440, 900],
  [1920, 1080],
  [1280, 650],
  [1280, 450],
  [768, 500],
] as const;
const SHEET_SIZES = [
  [1280, 800],
  [1280, 500],
  [768, 700],
] as const;
const ONBOARDING_SIZES = [
  [1280, 650],
  [768, 500],
  [1280, 400],
] as const;

const SHEETS = ['log', 'payment?studentId=bs-0', 'student-form', 'student-form?id=bs-0', 'group-form', 'group-form?id=bg-0', 'avatar?studentId=bs-0', 'avatar?teacher=1', 'report/bs-0'];
const ROUTES = ['', 'calendar', 'students', 'students/bs-0', 'students/group/bg-0', 'money', 'settings'];

/** The single-column page region, or the students list pane when the split view is up. */
const mainRegion = (page: Page) => page.getByRole('main').first();

/** In-app navigation, then wait until the page has its data (the loading state has a main of its own). */
async function go(app: App, name: Parameters<App['tab']>[0]) {
  await app.go(name);
  await app.ready();
}

for (const [w, h] of SIZES) {
  const split = w >= 1000;
  test.describe(`${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('Today, Money and Settings scroll their own region; the sidebar stays', async ({ page, app }) => {
      await app.seedBulk();
      for (const name of ['today', 'money', 'settings'] as const) {
        await go(app, name);
        await expectScrollable(page, mainRegion(page), { label: name });
        await expectShellStill(page, name);
        // Right after navigating, with no click anywhere: PageDown already scrolls (focus is in the page region).
        await go(app, name === 'today' ? 'money' : 'today');
        await go(app, name);
        await expectKeyboardScroll(page, mainRegion(page), name, { click: false });
      }
      await app.open('settings');
      await expectKeyboardScroll(page, mainRegion(page), 'settings after a fresh load', { click: false });
    });

    test('Students: list and detail scroll independently', async ({ page, app }) => {
      await app.seedBulk();
      await go(app, 'students');
      const list = split ? page.getByRole('complementary', { name: app.t('common.tabs.students') }) : mainRegion(page);
      await expectScrollable(page, list, { label: 'students list' });
      await expectShellStill(page, 'students list');

      await app.open('students/bs-0');
      const detail = page.getByRole('main').last();
      if (split) {
        const pane = page.getByRole('complementary', { name: app.t('common.tabs.students') });
        await expectScrollable(page, pane, { label: 'students pane next to a detail' });
        await pane.evaluate((e) => (e.scrollTop = 0));
        // The detail does not scroll when the wheel is over the list, and vice versa (exactly one region per notch).
        const box = (await pane.boundingBox())!;
        expect(await wheelAt(page, box.x + box.width / 2, box.y + box.height / 2, 200), 'wheel over the list moved more than the list').toHaveLength(1);
      }
      await expectScrollable(page, detail, { label: 'student detail (last section reachable)' });
      await expectShellStill(page, 'student detail');
      await expectKeyboardScroll(page, detail, 'student detail');
    });

    test('Calendar: week grid starts near now, head stays sticky, Agenda day clicks never scroll the page', async ({ page, app, t }) => {
      await app.seedBulk();
      await go(app, 'calendar');
      const scroller = page.locator('[class*="_scroll_"]').first();
      const overflows = await scroller.evaluate((e) => e.scrollHeight > e.clientHeight + 1);
      if (overflows) {
        // Opens scrolled to the working day, not at midnight (the clock is frozen at 10:00).
        await expect.poll(() => scroller.evaluate((e) => e.scrollTop), { message: 'week grid opened at midnight' }).toBeGreaterThan(0);
        await expectScrollable(page, scroller, { label: 'week grid' });
        const gap = await scroller.evaluate((s) => {
          const hd = s.querySelector('[class*="_head_"]');
          return hd ? hd.getBoundingClientRect().top - s.getBoundingClientRect().top : null;
        });
        if (gap !== null) expect(Math.abs(gap), 'sticky day header drifted from the top of the grid').toBeLessThanOrEqual(1);
      }
      await expectShellStill(page, 'calendar');

      // Below 480px of height the phone layout shows the agenda only: no Week/Agenda switcher.
      const agenda = page.getByRole('radio', { name: exact(t('calendar.view.agenda')) });
      if (await agenda.count()) await pickRadio(agenda);
      const days = page.locator('button[aria-describedby^="ds-"]');
      await expect(days.first()).toBeVisible();
      for (const i of [5, 2, 6]) {
        await days.nth(i).click();
        // Jumping to a day scrolls the agenda list, never the page behind it: title, toolbar and switcher stay on screen.
        await expect.poll(() => mainRegion(page).evaluate((e) => e.scrollTop), { message: `day ${i}: main scrolled` }).toBe(0);
        await expect(page.getByRole('heading', { level: 1 }), `day ${i}: title`).toBeInViewport();
        await expect(page.getByRole('button', { name: exact(t('calendar.nextWeek')) }), `day ${i}: toolbar`).toBeInViewport();
        if (await agenda.count()) await expect(agenda, `day ${i}: view switcher`).toBeInViewport();
        await expectDocumentStill(page, `agenda day ${i}`);
      }
    });

    test('the sidebar (or tab bar) is fully reachable at this height', async ({ page, app }) => {
      await app.seedBulk();
      const side = page.locator('aside').first();
      if (await side.isVisible()) {
        const overflow = await side.evaluate((e) => e.scrollHeight > e.clientHeight + 1);
        if (overflow) {
          expect(await side.evaluate((e) => getComputedStyle(e).overflowY), 'a sidebar taller than the window must scroll itself').toMatch(/auto|scroll/);
          await expectScrollable(page, side, { label: 'sidebar' });
        } else {
          for (const link of await side.getByRole('link').all()) await expect(link).toBeInViewport({ ratio: 1 });
        }
      } else {
        await expect(page.locator('nav[class*="bar"]')).toBeInViewport({ ratio: 1 });
      }
    });

    test('every control on every page can be hit', async ({ page, app }) => {
      await app.seedBulk();
      for (const path of ROUTES) {
        await app.open(path);
        await expectControls(page, `/${path}`);
      }
    });
  });
}

for (const [w, h] of SHEET_SIZES) {
  test.describe(`sheets at ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('header stays on screen, the body scrolls on its own, the backdrop moves nothing', async ({ page, app }) => {
      await app.seedBulk();
      for (const path of SHEETS) {
        await app.open(path);
        await expect(app.sheet, path).toBeVisible();
        const box = (await app.sheet.boundingBox())!;
        expect.soft(box.y, `${path}: sheet top`).toBeGreaterThanOrEqual(0);
        expect.soft(box.y + box.height, `${path}: sheet bottom`).toBeLessThanOrEqual(h + 1);
        await expect.soft(app.sheet.locator('header'), `${path}: header`).toBeInViewport({ ratio: 1 });
        const body = app.sheet.locator(':scope > [class*="_body_"]');
        if (await body.evaluate((e) => e.scrollHeight > e.clientHeight + 1)) await expectScrollable(page, body, { label: `${path}: sheet body` });
        expect.soft(await wheelAt(page, 6, h / 2, 400), `${path}: wheel on the backdrop moved something`).toEqual([]);
        await expectDocumentStill(page, path);
      }
    });
  });
}

test.describe('owner picker', () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  const open = async (page: Page, app: App) => {
    await app.seedBulk();
    await app.open('log');
    await expect(app.sheet).toBeVisible();
    await app.sheet.getByRole('button', { name: exact(app.t('capture.owner.search')) }).click();
    await expect(app.dialogs).toHaveCount(2);
    return app.dialogs.last();
  };

  const activeInView = (picker: Locator) =>
    picker.evaluate((p) => {
      const id = p.querySelector('[role="combobox"]')?.getAttribute('aria-activedescendant');
      const a = id ? document.getElementById(id) : null;
      const list = p.querySelector('[role="listbox"]')!.getBoundingClientRect();
      const r = a?.getBoundingClientRect();
      return !!r && r.top >= list.top - 1 && r.bottom <= list.bottom + 1;
    });

  test('the wheel scrolls the list only; ArrowDown keeps the active option in view; Enter chooses', async ({ page, app }) => {
    const picker = await open(page, app);
    await expectScrollable(page, picker.getByRole('listbox'), { label: 'picker list' });
    await picker.getByRole('listbox').evaluate((e) => (e.scrollTop = 0));
    await picker.getByRole('combobox').focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
    await expect.poll(() => activeInView(picker), { message: 'active option scrolled out of the list after 40 x ArrowDown' }).toBe(true);
    await page.keyboard.press('Enter');
    await expect(app.dialogs).toHaveCount(1); // only the picker closed
  });

  test('Escape closes the picker first, then the sheet', async ({ page, app }) => {
    const picker = await open(page, app);
    await picker.getByRole('combobox').focus();
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Escape');
    await expect(app.dialogs).toHaveCount(1);
    await page.keyboard.press('Escape');
    await expect(app.dialogs).toHaveCount(0);
  });
});

for (const [w, h] of ONBOARDING_SIZES) {
  test.describe(`onboarding at ${w}x${h}`, () => {
    test.use({ viewport: { width: w, height: h } });

    test('every step keeps its controls reachable', async ({ page, app, t }) => {
      await app.open();
      const forward = new RegExp(`^(${[t('onboarding.next'), t('onboarding.sync.localTitle')].map(esc).join('|')})`, 'i');
      const start = page.getByRole('button', { name: has(t('onboarding.finish.start')) });
      const ahead = page.getByRole('button', { name: forward });
      for (let step = 0; step < 9; step++) {
        await expect(start.or(ahead).first()).toBeVisible(); // the next step has rendered
        await expectControls(page, `onboarding step ${step}`);
        if (await start.count()) {
          await start.click();
          break;
        }
        await ahead.first().click();
        await expect(page.getByRole('progressbar', { name: t('onboarding.progress', { step: step + 2, total: 9 }) }), `step ${step + 1} moved on`).toBeVisible();
        await settle(page);
      }
      await expect(app.tab('today')).toBeVisible({ timeout: 20_000 }); // the workspace shows once the database is ready
    });
  });
}
