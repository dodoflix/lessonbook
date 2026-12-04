// Quality gates shared by the specs: overflow, layout shift, accessibility.
import AxeBuilder from '@axe-core/playwright';
import { type Page, expect } from '@playwright/test';

/** Install before the first navigation: records every layout shift (also those right after input, which CLS ignores). */
export async function trackShifts(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __shifts: number };
    w.__shifts = 0;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries() as unknown as { value: number }[]) w.__shifts += e.value;
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {
      /* Firefox and WebKit have no layout-shift entries */
    }
  });
}

export const supportsShifts = (page: Page) => page.evaluate(() => PerformanceObserver.supportedEntryTypes?.includes('layout-shift') ?? false);

export const shiftTotal = (page: Page) => page.evaluate(() => (window as unknown as { __shifts: number }).__shifts ?? 0);

/**
 * Wait until the page is visually still: no running finite CSS animation or transition (sheets fade in, buttons
 * cross-fade disabled→enabled; axe would sample half-blended colours) and one more frame has been painted.
 */
export async function settle(page: Page) {
  await page.waitForFunction(
    () =>
      new Promise<boolean>((resolve) =>
        requestAnimationFrame(() =>
          requestAnimationFrame(() =>
            resolve(
              // A dialog stays in the top layer (backdrop included) until its closing animation's end handler closes it.
              !document.querySelector('dialog[open][class*="_closing_"]') &&
                document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity),
            ),
          ),
        ),
      ),
  );
}

/** Run `action` and assert it shifted the layout by (almost) nothing. Chromium only; elsewhere the action just runs. */
export async function expectStable(page: Page, action: () => Promise<unknown>, label = 'action') {
  const before = await shiftTotal(page);
  await action();
  await settle(page);
  const delta = (await shiftTotal(page)) - before;
  if (await supportsShifts(page)) expect.soft(delta, `layout shift caused by ${label}`).toBeLessThan(0.02);
}

/** Nothing wider than the viewport: no horizontal scrolling anywhere. */
export async function expectNoOverflow(page: Page, label = 'page') {
  const r = await page.evaluate(() => {
    const de = document.documentElement;
    const wide: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('body *')) {
      const b = el.getBoundingClientRect();
      if (b.width && b.right > de.clientWidth + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('[aria-hidden="true"]')) {
        // Only a problem when no scroll container between the element and the page clips it.
        let p: HTMLElement | null = el.parentElement;
        let clipped = false;
        while (p && p !== document.body) {
          const o = getComputedStyle(p);
          if (/(auto|scroll|hidden|clip)/.test(o.overflowX) && p.getBoundingClientRect().right <= de.clientWidth + 1) clipped = true;
          p = p.parentElement;
        }
        if (!clipped) wide.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} right=${Math.round(b.right)}`);
      }
    }
    return { scroll: de.scrollWidth, client: de.clientWidth, bodyScroll: document.body.scrollWidth, wide: wide.slice(0, 5) };
  });
  // Soft: one run lists every offending screen instead of stopping at the first.
  expect.soft(r.scroll, `${label}: documentElement scrollWidth ${r.scroll} > viewport ${r.client}`).toBeLessThanOrEqual(r.client);
  expect.soft(r.bodyScroll, `${label}: body scrollWidth`).toBeLessThanOrEqual(r.client);
  expect.soft(r.wide, `${label}: elements past the right edge`).toEqual([]);
}

/** axe-core: no serious or critical violations (WCAG 2.x A/AA). `include` scopes the scan (e.g. an open dialog). */
export async function expectAccessible(page: Page, label = 'page', include?: string) {
  await settle(page);
  // axe's rules are DOM-based, so Chromium and WebKit cover them; injecting axe into Playwright's
  // Firefox build crashes its content process on the next click (seen on the onboarding billing step).
  if (page.context().browser()?.browserType().name() === 'firefox') return;
  let b = new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']);
  if (include) b = b.include(include);
  const { violations } = await b.analyze();
  const bad = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect.soft(
    bad.map((v) => `${v.id} (${v.impact}): ${v.help} → ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} [${n.any.map((c) => c.message).join('; ')}]`).join(' | ')}`),
    `${label}: accessibility`,
  ).toEqual([]);
}

/** All three gates for the current screen. */
export async function expectQuality(page: Page, label: string, include?: string) {
  await expectNoOverflow(page, label);
  await expectAccessible(page, label, include);
}
