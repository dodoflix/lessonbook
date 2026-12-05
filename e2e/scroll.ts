// Desktop scrolling gates (wheel and keyboard). The shell is a fixed viewport: the document never scrolls, exactly one
// region moves per wheel notch, and what lies beyond the fold is reachable. Ported from the DesktopScroll probe.
import { type Locator, type Page, expect } from '@playwright/test';

/** scrollTop of the document and of every element that is scrolled, keyed by position + name (stable between snapshots). */
export const scrollState = (page: Page) =>
  page.evaluate(() => {
    const out: Record<string, number> = { '<document>': document.scrollingElement!.scrollTop };
    document.querySelectorAll('body *').forEach((el, i) => {
      if (el.scrollTop) out[`${el.tagName.toLowerCase()}[${el.getAttribute('aria-label') ?? String(el.className).split(' ')[0]}]#${i}`] = el.scrollTop;
    });
    return out;
  });

const frames = (page: Page) => page.evaluate(() => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));

/** Wheel `dy` at (x, y); returns the scrollers whose position changed. Pass `region` when it must scroll: the wheel is awaited there. */
export async function wheelAt(page: Page, x: number, y: number, dy = 300, region?: Locator) {
  const before = await scrollState(page);
  const top = await region?.evaluate((e) => e.scrollTop);
  await page.mouse.move(x, y);
  await page.mouse.wheel(0, dy);
  // Delivery is asynchronous and slow runners (WebKit) take well over a fixed delay: wait for a scroll that is due; only "nothing may move" needs the grace period.
  if (region) await expect.poll(() => region.evaluate((e) => e.scrollTop), { message: 'the wheel did not scroll the region' }).not.toBe(top);
  await page.waitForTimeout(150);
  await frames(page);
  const after = await scrollState(page);
  return Object.keys({ ...before, ...after }).filter((k) => (before[k] ?? 0) !== (after[k] ?? 0));
}

/** Middle of the part of `region` that is on screen. */
async function visibleCentre(page: Page, region: Locator) {
  const box = (await region.boundingBox())!;
  const vp = page.viewportSize()!;
  const top = Math.max(box.y, 0);
  const bottom = Math.min(box.y + box.height, vp.height);
  return { x: box.x + box.width / 2, y: (top + bottom) / 2 };
}

/** The region's content is taller than its box (data may still be streaming in, so give it a moment). */
export const expectOverflowing = (region: Locator, label: string) =>
  expect
    .poll(() => region.evaluate((e) => e.scrollHeight - e.clientHeight), { message: `${label}: scrollHeight must exceed clientHeight (not overflowing: the box grew to its content, or there is too little data)` })
    .toBeGreaterThan(1);

/** The document is not the scroller: scrollTop 0 and nothing taller than the window. */
export async function expectDocumentStill(page: Page, label = 'page') {
  const doc = await page.evaluate(() => ({ top: document.scrollingElement!.scrollTop, height: document.scrollingElement!.scrollHeight, inner: innerHeight }));
  expect.soft(doc.top, `${label}: document scrollTop`).toBe(0);
  expect.soft(doc.height, `${label}: document scrollHeight vs window ${doc.inner} (the shell must be a fixed viewport)`).toBeLessThanOrEqual(doc.inner);
}

/**
 * The wheel over `region` scrolls that region and nothing else, down to its last child, and the document stays put.
 * The region must really overflow: seed more data (`app.seedBulk()`) or fix the layout when the box grew to its content.
 */
export async function expectScrollable(page: Page, region: Locator, { label = 'region', maxWheels = 60 } = {}) {
  await region.evaluate((e) => (e.scrollTop = 0));
  await expectOverflowing(region, label);
  const m = await region.evaluate((el) => ({ top: el.scrollTop }));

  const { x, y } = await visibleCentre(page, region);
  const moved = await wheelAt(page, x, y, 300, region);
  const top = await region.evaluate((e) => e.scrollTop);
  expect(top, `${label}: a wheel at (${Math.round(x)}, ${Math.round(y)}) did not scroll the region; moved: ${JSON.stringify(moved)}`).toBeGreaterThan(m.top);
  expect(moved.length, `${label}: the wheel moved ${JSON.stringify(moved)}`).toBe(1);

  for (let i = 0; i < maxWheels; i++) {
    if (await region.evaluate((e) => e.scrollTop + e.clientHeight >= e.scrollHeight - 1)) break;
    await page.mouse.wheel(0, 600);
    await page.waitForTimeout(60);
  }
  const last = await region.evaluate((el) => {
    const r = (el.lastElementChild ?? el).getBoundingClientRect();
    const c = el.getBoundingClientRect();
    return { bottom: r.bottom, clip: Math.min(c.bottom, innerHeight) };
  });
  expect(last.bottom, `${label}: last child bottom ${Math.round(last.bottom)} is below the visible region bottom ${Math.round(last.clip)}`).toBeLessThanOrEqual(last.clip + 2); // 2px: fractional line heights round differently per engine
  await expectDocumentStill(page, label);
}

/**
 * PageDown scrolls `region`. By default after a click inside it; `{ click: false }` presses the key with no click at all
 * (right after navigating), which only works when the page moved focus into its scroll region.
 */
export async function expectKeyboardScroll(page: Page, region: Locator, label = 'region', { click = true } = {}) {
  await expectOverflowing(region, label);
  await region.evaluate((e) => (e.scrollTop = 0));
  // No click: the page itself must have taken focus once it was up (focus still on the sidebar link would make PageDown scroll nothing).
  if (!click) await expect(region, `${label}: the page region takes focus after navigating`).toBeFocused();
  if (click) {
    const box = (await region.boundingBox())!;
    await page.mouse.click(box.x + box.width - 8, box.y + 8);
  }
  // Pressed again when the first press lands while the page is still laying out; every press is a plain key press.
  await expect(async () => {
    await page.keyboard.press('PageDown');
    expect(await region.evaluate((e) => e.scrollTop), `${label}: PageDown ${click ? 'after a click inside' : 'with no click'} did not scroll the region`).toBeGreaterThan(0);
  }).toPass({ timeout: 8000, intervals: [300, 600, 1000] });
  await expectDocumentStill(page, label);
}

/** Sidebar (or bottom bar) stays exactly where it is: on screen, top at 0 for the sidebar, and the document unscrolled. */
export async function expectShellStill(page: Page, label = 'shell') {
  const r = await page.evaluate(() => {
    const shown = (e: Element | null) => (e && getComputedStyle(e).display !== 'none' ? e.getBoundingClientRect() : null);
    const side = shown(document.querySelector('aside'));
    const bar = shown(document.querySelector('nav[class*="bar"]'));
    return { side: side && { top: side.top, bottom: side.bottom }, bar: bar && { top: bar.top, bottom: bar.bottom }, inner: innerHeight };
  });
  if (r.side) {
    expect.soft(r.side.top, `${label}: sidebar moved`).toBe(0);
    expect.soft(r.side.bottom, `${label}: sidebar bottom past the window`).toBeLessThanOrEqual(r.inner + 1);
  }
  if (r.bar) expect.soft(r.bar.bottom, `${label}: tab bar left the window`).toBeLessThanOrEqual(r.inner + 1);
  await expectDocumentStill(page, label);
}
