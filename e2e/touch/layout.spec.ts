// Touch: layout sweeps per route (hit, size, font), focus never hides under the tab bar, landscape nav, safe areas, spacing.
import type { Page } from '@playwright/test';

import { exact } from '../app';
import { expect, test } from '../fixtures';
import { expectControls, expectNoOverflow, settle } from '../quality';
import { box, expectTargetSize, firstStudentId, hasSidebar, route, tabBar, tap, tapClose, tapLog } from '../touch';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

// The week grid (sidebar layouts, i.e. iPad) sizes an event by its duration: a 30-minute lesson is 24px tall, the WCAG 2.2 minimum (checked by axe below).
const minTarget = async (page: Page, path: string) => (path === 'calendar' && (await hasSidebar(page)) ? 24 : 44);

test('every page: controls are hit-testable, at least 44px, inputs at least 16px, nothing overflows sideways', async ({ page, app }) => {
  const id = await firstStudentId(app);
  for (const path of ['', 'calendar', 'students', `students/${id}`, 'money', 'settings', 'log']) {
    await app.open(path);
    await settle(page);
    const scope = path === 'log' ? 'dialog[open]' : 'body';
    await expectNoOverflow(page, path || 'today');
    await expectControls(page, path || 'today', { scope, minSize: await minTarget(page, path), minFont: 16 });
    await expectTargetSize(page, path || 'today', scope === 'body' ? undefined : scope);
  }
});

test('focus() never leaves a control under the tab bar', async ({ page, app, browserName }) => {
  test.skip(await hasSidebar(page), 'no tab bar in the sidebar layout');
  test.skip(browserName === 'webkit', 'WebKit does not honour scroll-padding when focus() reveals an element that is already inside the scroll port; Chromium enforces the rule');
  for (const name of ['settings', 'money', 'students', 'today', 'calendar'] as const) {
    await app.go(name);
    await settle(page);
    const covered = await page.evaluate(() => {
      const bar = document.querySelector('nav[class*="bar"]')!.getBoundingClientRect();
      const main = document.querySelector('main')!;
      const out: string[] = [];
      for (const el of main.querySelectorAll<HTMLElement>('a[href],button,input:not([type=hidden]),textarea,select')) {
        if (!el.getClientRects().length) continue;
        main.scrollTo(0, 0);
        el.focus({ preventScroll: false });
        const r = (el.closest('label') ?? el).getBoundingClientRect();
        if (r.bottom > bar.top + 1 && r.top < bar.bottom) out.push(`${(el.getAttribute('aria-label') || el.textContent || el.id || el.tagName).trim().slice(0, 28)} [${Math.round(r.top)}-${Math.round(r.bottom)} vs bar ${Math.round(bar.top)}]`);
      }
      return out;
    });
    expect(covered, `${name}: focused controls under the tab bar`).toEqual([]);
  }
});

test.describe('landscape phone', () => {
  test.beforeEach(({ viewport }) => {
    test.skip(!viewport || viewport.width <= viewport.height, 'landscape projects only');
  });

  test('all navigation is reachable by touch and the document never scrolls', async ({ page, app }) => {
    const docFits = () => page.evaluate(() => document.scrollingElement!.scrollHeight <= innerHeight + 1);
    for (const [name, path] of [
      ['calendar', '/calendar'],
      ['students', '/students'],
      ['money', '/money'],
      ['settings', '/settings'],
      ['today', '/'],
    ] as const) {
      // Settings is the gear on a phone-style layout and a sidebar link otherwise; both are named Settings.
      await tap(app.tab(name));
      await expect.poll(() => route(page), name).toBe(path);
      // Polled: during the route crossfade both pages are mounted for a moment.
      await expect.poll(docFits, { message: `${name}: the document scrolls (shell must be a fixed viewport)` }).toBe(true);
    }
    // The nav container itself fits: the sidebar scrolls inside, the bar stays on screen.
    if (await hasSidebar(page)) {
      const side = await page.locator('aside').first().evaluate((e) => ({ overflow: getComputedStyle(e).overflowY, over: e.scrollHeight > e.clientHeight, bottom: e.getBoundingClientRect().bottom }));
      if (side.over) expect(side.overflow, 'a sidebar taller than the screen must scroll itself').toMatch(/auto|scroll/);
    } else {
      await expect(tabBar(page)).toBeInViewport({ ratio: 1 });
    }
    await tapLog(app);
    await tapClose(app);
  });

  test('every page: controls are hit-testable and 44px', async ({ page, app }) => {
    for (const path of ['', 'calendar', 'students', 'money', 'settings']) {
      await app.open(path);
      await settle(page);
      await expectControls(page, `landscape ${path || 'today'}`, { minSize: await minTarget(page, path), minFont: 16 });
    }
  });
});

test.describe('safe areas (Android, CDP)', () => {
  test.beforeEach(({ browserName, isPhone }) => {
    test.skip(browserName !== 'chromium' || !isPhone, 'Chromium phone only: Emulation.setSafeAreaInsetsOverride');
  });

  test('the tab bar and the picker clear the home indicator', async ({ page, app, t }) => {
    const bottom = 34;
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom, left: 0, right: 0 } });
    await app.open();
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom, left: 0, right: 0 } });
    await settle(page);
    const m = await page.evaluate(() => {
      const bar = document.querySelector('nav[class*="bar"]')!.getBoundingClientRect();
      return { innerH: innerHeight, barBottom: bar.bottom, links: [...document.querySelectorAll('nav[class*="bar"] a')].map((a) => ({ name: a.getAttribute('aria-label') || a.textContent!.trim(), bottom: a.getBoundingClientRect().bottom })) };
    });
    expect(m.barBottom, 'tab bar reaches the screen bottom').toBeGreaterThanOrEqual(m.innerH - 1);
    for (const l of m.links) expect(l.bottom, `${l.name} sits above the home indicator`).toBeLessThanOrEqual(m.innerH - bottom + 1);

    await tapLog(app);
    await tap(app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }));
    const list = app.dialogs.last().getByRole('listbox');
    await box(app.dialogs.last()); // the picker slides in: measure it at rest
    // Scroll whatever scrolls (the list or its container) to the end, then look at the last option.
    await list.evaluate((e) => {
      for (let p: Element | null = e; p; p = p.parentElement) if (p.scrollHeight > p.clientHeight) p.scrollTop = p.scrollHeight;
    });
    const last = await list.getByRole('option').last().evaluate((e) => e.getBoundingClientRect().bottom);
    expect(last, 'last picker option clears the home indicator').toBeLessThanOrEqual(m.innerH - bottom + 1);
  });
});

test('phone: the Students/Groups switcher has air above and below (never a 0px gap)', async ({ page, app, t, isPhone }) => {
  test.skip(!isPhone, 'phone portrait only');
  await app.go('students');
  const gaps = await page
    .getByRole('radio', { name: exact(t('people.list.students')) })
    .evaluate((radio) => {
      const sw = (radio.closest('[role="radiogroup"]') ?? radio.closest('label')!.parentElement!) as HTMLElement;
      const neighbour = (dir: 'previousElementSibling' | 'nextElementSibling') => {
        let n: HTMLElement | null = sw;
        while (n && !n[dir]) n = n.parentElement;
        return n?.[dir] as HTMLElement | null;
      };
      const r = sw.getBoundingClientRect();
      const above = neighbour('previousElementSibling')?.getBoundingClientRect();
      const below = neighbour('nextElementSibling')?.getBoundingClientRect();
      return { above: above ? r.top - above.bottom : null, below: below ? below.top - r.bottom : null };
    });
  expect(gaps.above, 'gap above the switcher').not.toBeNull();
  expect(gaps.below, 'gap below the switcher').not.toBeNull();
  expect(gaps.above!, 'gap above the switcher').toBeGreaterThanOrEqual(4);
  expect(gaps.below!, 'gap below the switcher').toBeGreaterThanOrEqual(4);
});

// iPad Split View / Slide Over: the window is 320-678 wide (bottom sheet) or >= 768 (centred card); either way the sheet is whole and usable.
test('tablet: sheets fit every Split View width', async ({ page, app, t, isPhone }) => {
  test.skip(isPhone, 'tablet widths only');
  const { height } = page.viewportSize()!;
  for (const width of [320, 507, 678, 768, 1024]) {
    await page.setViewportSize({ width, height });
    for (const path of ['student-form', 'log']) {
      await app.open(path);
      await expect(app.sheet, `${width} ${path}`).toBeVisible();
      await settle(page);
      const b = await box(app.sheet);
      expect(b.x, `${width} ${path}: left`).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width, `${width} ${path}: right`).toBeLessThanOrEqual(width);
      expect(b.y, `${width} ${path}: top`).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, `${width} ${path}: bottom`).toBeLessThanOrEqual(height);
      await expect(app.sheet.getByRole('button', { name: exact(t('common.actions.save')) }), `${width} ${path}: Save`).toBeInViewport({ ratio: 1 });
      await expectNoOverflow(page, `${width} ${path}`);
    }
  }
});
