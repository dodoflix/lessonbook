// Touch helpers for the ios-* / android-* projects. A tap here means a real touch at a real point: it must land on the
// target (what `elementFromPoint` says), never `force`d, so a covering layer or a too-small hit area fails the test.
import AxeBuilder from '@axe-core/playwright';
import { type CDPSession, type Locator, type Page, expect } from '@playwright/test';

import type { App } from './app';
import { exact } from './app';
import { settle } from './quality';

export type Point = { x: number; y: number };

/** Pathname inside the app (without /lessonbook). */
export const route = (page: Page) => new URL(page.url()).pathname.replace(/^\/lessonbook/, '') || '/';

/** Does the element at (x, y) belong to `target` (or its label)? Describes the culprit when not. */
export async function hitAt(page: Page, p: Point, target: Locator): Promise<{ ok: boolean; top: string }> {
  const handle = await target.elementHandle();
  if (!handle) return { ok: false, top: 'target is not in the DOM' };
  try {
    return await page.evaluate(
      ([el, x, y]) => {
        const node = el as Element;
        const top = document.elementFromPoint(x as number, y as number);
        const label = node instanceof HTMLInputElement ? node.closest('label') : null;
        return { ok: !!top && (node.contains(top) || !!label?.contains(top)), top: top ? `${top.tagName.toLowerCase()}.${String(top.className).split(' ')[0]}` : 'nothing' };
      },
      [handle, p.x, p.y] as const,
    );
  } finally {
    await handle.dispose();
  }
}

/** Bounding box of `loc` once it is on screen and has stopped moving (sheets slide in; a box read mid-animation is somewhere else). */
export async function box(loc: Locator) {
  await settle(loc.page());
  await loc.scrollIntoViewIfNeeded();
  let prev = '';
  for (let i = 0; i < 40; i++) {
    const b = await loc.boundingBox();
    if (!b) throw new Error('touch: element has no box');
    const now = JSON.stringify(b);
    if (now === prev) return b;
    prev = now;
    await loc.page().waitForTimeout(50);
  }
  throw new Error('touch: element keeps moving');
}

export async function centre(loc: Locator): Promise<Point> {
  const b = await box(loc);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Touch `target` at point `p` (default: its centre), asserting first that the point really hits it. */
export async function tapAt(page: Page, p: Point, target: Locator) {
  const hit = await hitAt(page, p, target);
  expect(hit.ok, `tap at (${Math.round(p.x)}, ${Math.round(p.y)}) lands on ${hit.top}, not on the target`).toBe(true);
  await page.touchscreen.tap(p.x, p.y);
}

/** Touch the centre of `loc`. Retried while the page re-renders under it (detached, moving, covered for a moment); the touch itself happens once. */
export async function tap(loc: Locator) {
  await expect(async () => tapAt(loc.page(), await centre(loc), loc)).toPass({ timeout: 6000 });
}

/**
 * Touch `loc` and wait for a dialog to open. A tap right after a sheet closed is swallowed on purpose (tap shield), so the
 * touch is repeated until the dialog shows; it is never repeated once a dialog is up.
 */
export async function tapOpens(app: App, loc: Locator) {
  await expect(async () => {
    await tapAt(app.page, await centre(loc), loc);
    await expect(app.dialogs.first()).toBeVisible({ timeout: 2500 });
  }).toPass({ timeout: 12_000 });
}

/** Touch a radio the way a finger does: on the label tile that covers it (the input itself when it has no label). */
export async function tapChoice(radio: Locator) {
  const label = radio.locator('xpath=ancestor::label[1]');
  await tap((await label.count()) ? label : radio);
}

/**
 * Two touches whose fingers land `gapMs` apart at the same point (an impatient double tap on a launcher or Save). The time the first
 * `tap()` call took to come back counts against the gap: on a loaded runner it alone can exceed 400 ms, which would turn a 60 ms
 * double tap into two taps far apart.
 */
export async function doubleTapAt(page: Page, p: Point, gapMs = 0) {
  const t0 = Date.now();
  await page.touchscreen.tap(p.x, p.y);
  if (gapMs) await page.waitForTimeout(Math.max(0, gapMs - (Date.now() - t0)));
  await page.touchscreen.tap(p.x, p.y);
}

/** Start recording (page time) when a sheet first shows and when each finger comes down, so a test can tell whether its "double tap" really was one. */
export const recordTouches = (page: Page) =>
  page.evaluate(() => {
    type Rec = { downs: number[]; opened: number | null };
    const w = window as unknown as { __touches?: Rec };
    if (w.__touches) {
      w.__touches.downs.length = 0;
      w.__touches.opened = null;
      return;
    }
    const rec: Rec = (w.__touches = { downs: [], opened: null });
    addEventListener('pointerdown', (e) => rec.downs.push(e.timeStamp), true);
    new MutationObserver(() => {
      if (rec.opened === null && document.querySelector('dialog[open]')) rec.opened = performance.now();
    }).observe(document.body, { subtree: true, childList: true, attributes: true });
  });

/**
 * Was the second touch since `recordTouches` this late after the sheet opened (`ms`)? A loaded runner stretches a nominal 250 ms gap
 * to 700 ms; a tap that late is a real tap on the backdrop (the kit only ignores the first 400 ms), not the tail of a double tap.
 */
export const secondTouchLate = (page: Page, ms: number) =>
  page.evaluate((limit) => {
    const r = (window as unknown as { __touches?: { downs: number[]; opened: number | null } }).__touches;
    return !!r && r.downs.length > 1 && r.opened !== null && r.downs[1] - r.opened > limit;
  }, ms);

const sessions = new WeakMap<Page, CDPSession>();
/** Touch swipe through CDP (Chromium only: WebKit has no CDP). Resolves false where unsupported. */
export async function drag(page: Page, from: Point, to: Point, steps = 12): Promise<boolean> {
  if (page.context().browser()?.browserType().name() !== 'chromium') return false;
  let s = sessions.get(page);
  if (!s) sessions.set(page, (s = await page.context().newCDPSession(page)));
  const pt = (p: Point) => [{ x: p.x, y: p.y, id: 1 }];
  await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt(from) });
  for (let i = 1; i <= steps; i++) {
    await s.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pt({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps }) });
    await page.waitForTimeout(16);
  }
  await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  return true;
}

/** A sidebar layout (>= 768 wide and >= 480 tall) or the phone layout with the bottom bar. */
export const hasSidebar = (page: Page) => page.evaluate(() => matchMedia('(min-width: 768px) and (min-height: 480px)').matches);

/** The bottom tab bar, when the layout shows it. */
export const tabBar = (page: Page) => page.locator('nav[class*="bar"]');

/** The close (X) button of the outermost open sheet. */
export const closeButton = (app: App) => app.sheet.getByRole('button', { name: exact(app.t('common.actions.close')) });

/** Entries in the session history (a double tap must add exactly one). */
export const historyLength = (page: Page) => page.evaluate(() => history.length);

/**
 * Position in the session history (react-router's `state.idx`). Unlike `history.length` it does not count forward entries left behind
 * by a `history.back()`: a push after a back replaces them, so the length alone cannot tell whether an open added an entry.
 */
export const historyIndex = (page: Page) => page.evaluate(() => (history.state as { idx?: number } | null)?.idx ?? -1);

/** Open the Log sheet by touching the launcher (bottom-bar FAB, or the sidebar button on wide layouts). */
export async function tapLog(app: App) {
  await tapOpens(app, app.page.getByRole('link', { name: exact(app.t('common.logLesson')) }).first());
  await expect.poll(() => route(app.page)).toBe('/log');
  await box(app.sheet);
}

/** Close the top sheet with its X; retried because a tap right after an open can land on the animating sheet. */
export async function tapClose(app: App) {
  await tap(closeButton(app));
  await expect(app.dialogs).toHaveCount(0);
}

/** First student id in the list (the sample data's ids are generated), read from the row links. */
export async function firstStudentId(app: App) {
  await app.go('students');
  const href = await app.page.locator('a[href*="/students/"]:not([href*="/students/group/"])').first().getAttribute('href');
  const id = href?.match(/\/students\/([^/?#]+)/)?.[1];
  if (!id) throw new Error('no student link on /students');
  return id;
}

/**
 * iOS/iPadOS keyboard emulation. Safari leaves the layout viewport alone and only shrinks (and may pan) `visualViewport`; a
 * Playwright viewport resize is the Android behaviour. Call before navigating (init script), then `setKeyboard(page, 380)`.
 * `top` = how far Safari panned the visual viewport to reveal a field. The app reads `visualViewport` only through height,
 * offsetTop, scale and its resize/scroll events, which is all this fake provides.
 */
export const installKeyboard = (page: Page) =>
  page.addInitScript(`(() => {
    const t = new EventTarget();
    const st = { h: window.innerHeight, top: 0 };
    const vv = { get width() { return window.innerWidth; }, get height() { return st.h; }, get offsetTop() { return st.top; }, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1,
      addEventListener: (...a) => t.addEventListener(...a), removeEventListener: (...a) => t.removeEventListener(...a) };
    Object.defineProperty(window, 'visualViewport', { get: () => vv, configurable: true });
    window.__keyboard = (kb, top) => { st.h = window.innerHeight - kb - top; st.top = top; t.dispatchEvent(new Event('resize')); t.dispatchEvent(new Event('scroll')); };
  })();`);

/** Raise the emulated keyboard (`kb` px tall; 0 = down) with the visual viewport panned `top` px. */
export const setKeyboard = (page: Page, kb: number, top = 0) => page.evaluate(([k, t]) => (window as unknown as { __keyboard(kb: number, top: number): void }).__keyboard(k, t), [kb, top]);

/** Focus lands in a text-entry control: on a phone that raises the keyboard. */
export const isTextEntryFocused = (page: Page) =>
  page.evaluate(() => {
    const el = document.activeElement as HTMLElement | null;
    if (!el) return false;
    if (el instanceof HTMLTextAreaElement || el.isContentEditable) return true;
    return el instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit', 'range', 'file', 'color'].includes(el.type);
  });

/** axe `target-size` (WCAG 2.2 AA, 24px) on the current screen; the 44px rule is checked by `expectControls`. */
export async function expectTargetSize(page: Page, label: string, include?: string) {
  let b = new AxeBuilder({ page }).withTags(['wcag22aa']);
  if (include) b = b.include(include);
  const { violations } = await b.analyze();
  expect.soft(
    violations.filter((v) => v.id === 'target-size').flatMap((v) => v.nodes.map((n) => n.target.join(' '))),
    `${label}: WCAG 2.2 target size`,
  ).toEqual([]);
}
