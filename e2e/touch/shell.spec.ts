// Touch: the shell. Every tap lands on a real target (hit-tested), nothing is forced.
import { type Locator, type Page } from '@playwright/test';

import { exact } from '../app';
import { expect, test } from '../fixtures';
import { type Point, centre, hasSidebar, route, tap, tapAt, tapClose } from '../touch';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

const TABS = [
  ['calendar', '/calendar'],
  ['students', '/students'],
  ['money', '/money'],
  ['today', '/'],
] as const;

test('every tab opens its page and is marked current', async ({ page, app }) => {
  for (const [name, path] of TABS) {
    await tap(app.tab(name));
    await expect.poll(() => route(page), name).toBe(path);
    await expect(app.tab(name)).toHaveAttribute('aria-current', 'page');
  }
});

test.describe('the Log lesson launcher', () => {
  const fab = (page: Page, label: string) => page.getByRole('link', { name: exact(label) }).first();

  /** Touch `p`, retrying while a tap shield from a previous close swallows it; the sheet must open exactly once. */
  const openAt = (page: Page, app: { sheet: Locator }, p: Point, target: Locator) =>
    expect(async () => {
      await tapAt(page, p, target);
      await expect(app.sheet).toBeVisible({ timeout: 1500 });
    }).toPass({ timeout: 8000 });

  test('opens from its centre, its top edge above the bar, its side edge and its ring corner', async ({ page, app, t }) => {
    test.skip(await hasSidebar(page), 'the floating button belongs to the bottom-bar layout');
    const link = fab(page, t('common.logLesson'));
    const b = (await link.boundingBox())!;
    const points: Record<string, Point> = {
      centre: { x: b.x + b.width / 2, y: b.y + b.height / 2 },
      'top edge': { x: b.x + b.width / 2, y: b.y + 4 },
      'side edge': { x: b.x + 6, y: b.y + b.height / 2 },
      'ring corner': { x: b.x + b.width * 0.15, y: b.y + b.height * 0.15 },
    };
    for (const [name, p] of Object.entries(points)) {
      await openAt(page, app, p, link);
      await expect.poll(() => route(page), name).toBe('/log');
      await expect(app.dialogs).toHaveCount(1);
      await tapClose(app);
      await expect.poll(() => route(page), `${name} closed`).toBe('/');
    }
  });

  test('is a plain target in the sidebar layout', async ({ page, app, t }) => {
    test.skip(!(await hasSidebar(page)), 'bottom-bar layout');
    const link = fab(page, t('common.logLesson'));
    await openAt(page, app, await centre(link), link);
    await expect.poll(() => route(page)).toBe('/log');
    await tapClose(app);
  });
});

test('Settings is one tap from every tab page (the gear in the header, or the sidebar link)', async ({ page, app, t }) => {
  for (const name of ['today', 'calendar', 'students', 'money'] as const) {
    await tap(app.tab(name));
    await expect(app.tab(name)).toHaveAttribute('aria-current', 'page');
    const gear = page.getByRole('link', { name: exact(t('common.tabs.settings')) }).first();
    if (!(await hasSidebar(page))) await expect(page.getByRole('main').getByRole('link', { name: exact(t('common.tabs.settings')) }), `${name}: gear in the page header`).toBeVisible();
    await tap(gear);
    await expect.poll(() => route(page), name).toBe('/settings');
  }
});

test.describe('the Log lesson button while the page changes', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(await hasSidebar(page), 'the floating button belongs to the bottom-bar layout');
  });

  const fabLink = (page: Page, label: string) => page.getByRole('link', { name: exact(label) }).first();

  /** Sample the button every animation frame while a tab is tapped: it stays put, opaque and painted by the browser. */
  test('never moves, fades or unmounts on tab changes', async ({ page, app, t }) => {
    const link = fabLink(page, t('common.logLesson'));
    await expect(link).toBeVisible();
    await page.evaluate(() => {
      const w = window as unknown as { __fab: { t: number; x: number; y: number; w: number; h: number; opacity: number; visible: boolean }[]; __stop: boolean };
      w.__fab = [];
      w.__stop = false;
      const t0 = performance.now();
      const tick = () => {
        const el = document.querySelector('nav[class*="bar"] a[class*="fab"]');
        if (el) {
          const r = el.getBoundingClientRect();
          let opacity = 1;
          for (let n: Element | null = el; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
          w.__fab.push({ t: performance.now() - t0, x: r.x, y: r.y, w: r.width, h: r.height, opacity, visible: getComputedStyle(el).visibility === 'visible' });
        } else w.__fab.push({ t: performance.now() - t0, x: NaN, y: NaN, w: 0, h: 0, opacity: 0, visible: false });
        if (!w.__stop) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    for (const [name, path] of TABS) {
      await tap(app.tab(name));
      await expect.poll(() => route(page), name).toBe(path);
    }
    await page.waitForTimeout(500); // the fade and the accent tween finish
    const samples = await page.evaluate(() => {
      const w = window as unknown as { __fab: { t: number; x: number; y: number; w: number; h: number; opacity: number; visible: boolean }[]; __stop: boolean };
      w.__stop = true;
      return w.__fab;
    });
    expect(samples.length, 'sampled across the navigation').toBeGreaterThan(20);
    const { t: _first, ...first } = samples[0];
    for (const { t: _t, ...s } of samples) expect(s, 'the button is mounted, opaque and in the same place in every frame').toEqual({ ...first, opacity: 1, visible: true });
  });

  /** The plus glyph is painted in every frame of a tab change (it once disappeared while the section colour tweened). Chromium only: needs the screencast. */
  test('keeps painting its plus while the section colour changes', async ({ page, app, browserName, t }) => {
    test.skip(browserName !== 'chromium', 'frame capture uses the Chromium DevTools protocol');
    const link = fabLink(page, t('common.logLesson'));
    await expect(link).toBeVisible();
    const b = (await link.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const frames: string[] = [];
    cdp.on('Page.screencastFrame', (f) => {
      frames.push(f.data);
      void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId });
    });
    await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1 });
    for (const [name, path] of TABS) {
      await tap(app.tab(name));
      await expect.poll(() => route(page), name).toBe(path);
      await page.waitForTimeout(450);
    }
    await cdp.send('Page.stopScreencast');
    expect(frames.length, 'captured frames').toBeGreaterThan(20);
    // Per frame: pixels in the glyph's box that differ from the plain fill beside it.
    const glyph = await page.evaluate(
      async ({ frames, box }) => {
        const counts: number[] = [];
        for (const data of frames) {
          const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
          const k = img.width / innerWidth;
          const c = new OffscreenCanvas(img.width, img.height).getContext('2d')!;
          c.drawImage(img, 0, 0);
          const px = (x: number, y: number) => c.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
          const ref = px(box.x + 12, box.y + box.height / 2);
          let n = 0;
          for (let dx = -10; dx <= 10; dx += 2) for (let dy = -10; dy <= 10; dy += 2) {
            const p = px(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);
            if (Math.abs(p[0] - ref[0]) + Math.abs(p[1] - ref[1]) + Math.abs(p[2] - ref[2]) > 200) n++;
          }
          counts.push(n);
        }
        return counts;
      },
      { frames, box: b },
    );
    expect(Math.min(...glyph), `plus pixels per frame: ${glyph.join(',')}`).toBeGreaterThan(5);
  });
});
