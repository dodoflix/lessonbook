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

export interface ControlOptions {
  /** CSS scope, e.g. 'dialog[open]'. Default: the whole page (inert subtrees are skipped). */
  scope?: string;
  /** Minimum width and height of a target in px (44 on touch). 0 = do not check. */
  minSize?: number;
  /** Minimum font size of text inputs in px (16 stops iOS zooming on focus). 0 = do not check. */
  minFont?: number;
}

/**
 * Walk every interactive control in `scope`, scroll it into view and check: the element at its centre is the control (or
 * its label), the target is at least `minSize` in both directions, text inputs are at least `minFont`. Radios and checkboxes
 * are judged by the label tile that covers them. Inline links inside running text are exempt from the size check.
 * Soft assertions: one run lists every offender.
 */
export async function expectControls(page: Page, label: string, { scope = 'body', minSize = 0, minFont = 0 }: ControlOptions = {}) {
  // A sheet slides in: sweep it only once its entrance animation has ended and its box has stopped moving. The box alone is not enough:
  // on a loaded runner WebKit can go two polls without painting a frame, and a sheet still parked below the screen looks "still".
  await page.waitForFunction(
    () => {
      const d = document.querySelector('dialog[open]');
      const key = d ? JSON.stringify(d.getBoundingClientRect()) : '';
      const w = window as unknown as { __dlgBox?: string };
      const still = w.__dlgBox === key;
      w.__dlgBox = key;
      return still && (!d || d.getAnimations().every((a) => a.effect?.getComputedTiming().iterations === Infinity));
    },
    null,
    { polling: 120 },
  );
  const r = await page.evaluate(
    ({ scope, minSize, minFont }) => {
      const root = document.querySelector(scope) ?? document.body;
      const sel = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=option],[role=tab],[role=switch],[tabindex]:not([tabindex="-1"])';
      const name = (el: Element) => `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') || el.textContent || (el as HTMLInputElement).placeholder || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 30)}"`;
      const blocked: string[] = [];
      const small: string[] = [];
      const zoom: string[] = [];
      let n = 0;
      for (const el of root.querySelectorAll<HTMLElement>(sel)) {
        if (el.closest('[inert]') || el.closest('[aria-hidden="true"]')) continue;
        const cs = getComputedStyle(el);
        if (cs.visibility === 'hidden' || cs.display === 'none') continue;
        const label = el instanceof HTMLInputElement && ['radio', 'checkbox'].includes(el.type) ? el.closest('label') : null;
        const tgt = label ?? el;
        if (!tgt.getBoundingClientRect().width || !tgt.getBoundingClientRect().height) continue;
        n++;
        tgt.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
        const r = tgt.getBoundingClientRect();
        const x = r.x + r.width / 2;
        const y = r.y + r.height / 2;
        const top = document.elementFromPoint(x, y);
        const inView = x >= 0 && y >= 0 && x <= innerWidth && y <= innerHeight;
        if (!inView || !top || !(tgt.contains(top) || el.contains(top))) blocked.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)} covered by ${top ? `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}` : 'nothing'}${inView ? '' : ' (off screen)'}`);
        const inline = el.tagName === 'A' && cs.display === 'inline';
        if (minSize && !inline && (r.width < minSize - 0.5 || r.height < minSize - 0.5)) small.push(`${name(el)} ${Math.round(r.width)}x${Math.round(r.height)}`);
        if (minFont && el.matches('input:not([type=radio]):not([type=checkbox]),textarea,select') && parseFloat(cs.fontSize) < minFont) zoom.push(`${name(el)} ${cs.fontSize}`);
      }
      return { n, blocked, small, zoom };
    },
    { scope, minSize, minFont },
  );
  expect.soft(r.blocked, `${label}: controls that cannot be hit (${r.n} checked)`).toEqual([]);
  if (minSize) expect.soft(r.small, `${label}: targets under ${minSize}px`).toEqual([]);
  if (minFont) expect.soft(r.zoom, `${label}: inputs under ${minFont}px (iOS zooms on focus)`).toEqual([]);
}
