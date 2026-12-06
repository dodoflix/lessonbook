/**
 * Printing in an installed app (display-mode: standalone) and on iOS has no browser chrome or back button: a new tab or window would trap the
 * user. Every printable document (statement, parent report, export PDF) opens in an in-app preview with its own Close, and prints from there.
 * `standalone` is emulated the way browsers report it: the display-mode media query, plus `navigator.standalone` on WebKit.
 */
import type { Page } from '@playwright/test';

import { type App, exact, has, templated } from './app';
import { choose, openExport, submit } from './exports';
import { expect, test } from './fixtures';

declare global {
  interface Window {
    __printed: string[];
  }
}

let opened: unknown[] = [];

test.beforeEach(async ({ page, context }) => {
  await page.addInitScript(() => {
    const mm = window.matchMedia.bind(window);
    window.matchMedia = (q) => {
      const r = mm(q);
      return /display-mode:\s*standalone/.test(q) ? new Proxy(r, { get: (t, p) => (p === 'matches' ? true : typeof t[p as keyof MediaQueryList] === 'function' ? (t[p as keyof MediaQueryList] as () => unknown).bind(t) : t[p as keyof MediaQueryList]) }) : r;
    };
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    // Printing opens a system dialog: record which document was asked to print instead.
    window.__printed = [];
    window.print = () => void window.__printed.push('window');
    const real = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!.get!;
    Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
      get() {
        const win = real.call(this) as Window | null;
        if (win) win.print = () => void window.__printed.push(`frame:${win.document.body.innerText}`);
        return win;
      },
    });
  });
  opened = [];
  context.on('page', (p) => opened.push(p));
});

test.afterEach(() => {
  expect(opened, 'no new tab or window').toHaveLength(0);
});

const dialog = (page: Page) => page.locator('dialog[open][data-via]');
const entry = (page: Page) => page.evaluate(() => (history.state as { idx?: number } | null)?.idx ?? -1);
const isIos = (page: Page) => page.evaluate(() => /iPhone|iPad|iPod/.test(navigator.userAgent));

/** The preview is up with its header on screen and the document in the frame. */
async function expectPreview(app: App, docText: string | RegExp) {
  const { page, t } = app;
  const d = dialog(page);
  await expect(d).toBeVisible();
  const close = d.getByRole('button', { name: exact(t('common.actions.close')) });
  const print = d.getByRole('button', { name: has(t('common.actions.printPdf')) });
  for (const b of [close, print]) {
    await expect(b).toBeInViewport({ ratio: 1 });
    const box = (await b.boundingBox())!;
    expect(box.width).toBeGreaterThan(43.9); // subpixel layout on a scaled screen
    expect(box.height).toBeGreaterThan(43.9);
  }
  await expect(page.frameLocator('dialog[data-via] iframe').locator('body')).toContainText(docText);
  await expect(page.frameLocator('dialog[data-via] iframe').locator('body')).not.toContainText(t('common.actions.print')); // no stray Print button inside the document
  return { close, print };
}

/** Print goes to the document the platform can print: the frame, or on iOS the app page with the preview shown alone. */
async function expectPrinted(app: App, docText: string) {
  const { page } = app;
  await dialog(page).getByRole('button', { name: has(app.t('common.actions.printPdf')) }).click();
  await expect.poll(() => page.evaluate(() => window.__printed.length)).toBe(1);
  const printed = await page.evaluate(() => window.__printed[0]);
  if (await isIos(page)) return expect(printed).toBe('window'); // the document itself is the iframe shown in the preview
  expect(printed).toContain('frame:');
  if (docText) expect(printed).toContain(docText);
}

/** Close three ways, each returning to the screen it opened over: the button, Esc and browser Back. `reopen` shows the preview again. */
async function expectCloses(app: App, close: ReturnType<typeof dialog>, reopen: () => Promise<void>, screenIntact: () => Promise<void>) {
  const { page } = app;
  const idx = await entry(page);
  await close.click();
  await expect(dialog(page)).toHaveCount(0);
  await screenIntact();
  expect(await entry(page), 'history is back where it was').toBe(idx);

  await reopen();
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await screenIntact();

  await reopen();
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await screenIntact();
  expect(await entry(page)).toBe(idx);
}

test('statement: opens in-app over Earnings, prints from there, and Close / Esc / Back return to the same screen', async ({ page, app, t }) => {
  await app.seedSample();
  await app.go('money');
  const heading = page.getByRole('heading', { level: 1, name: t('common.tabs.earnings') });
  await expect(heading).toBeVisible();
  const url = page.url();
  const open = () => page.getByRole('button', { name: templated(app, 'money.statement.action') }).first().click();
  const owner = (await page.getByRole('button', { name: templated(app, 'money.statement.action') }).first().getAttribute('aria-label'))!;
  await open();
  await expectPreview(app, /\S/);
  await expectPrinted(app, '');
  await expectCloses(
    app,
    dialog(page).getByRole('button', { name: exact(t('common.actions.close')) }),
    async () => {
      await open();
      await expectPreview(app, /\S/);
    },
    async () => {
      await expect(heading).toBeVisible();
      expect(page.url()).toBe(url);
      await expect(page.getByRole('button', { name: exact(owner) }).first()).toBeVisible();
    },
  );
});

test('parent report: the preview opens over the report sheet, which keeps its note and period', async ({ page, app, t }) => {
  await app.seedSample();
  await app.go('students');
  await page.getByRole('link', { name: has('Mia Chen') }).first().click();
  await page.getByRole('main').last().getByRole('button', { name: exact(t('people.actions.report')) }).click();
  const note = app.sheet.getByRole('textbox', { name: exact(t('people.report.noteLabel')) });
  await app.sheet.getByRole('button', { name: exact(t('people.report.all')) }).click();
  await note.fill('Great progress, keep practising fractions.');
  const url = page.url();
  const open = () => app.sheet.getByRole('button', { name: exact(t('common.actions.print')) }).click();
  await open();
  await expectPreview(app, 'Great progress');
  await expectPrinted(app, 'Mia Chen');
  await expectCloses(
    app,
    dialog(page).getByRole('button', { name: exact(t('common.actions.close')) }),
    async () => {
      await open();
      await expectPreview(app, 'Great progress');
    },
    async () => {
      const sheet = page.locator('dialog[open]:not([data-via])');
      await expect(sheet.getByRole('textbox', { name: exact(t('people.report.noteLabel')) })).toHaveValue('Great progress, keep practising fractions.');
      await expect(sheet.getByRole('button', { name: exact(t('people.report.all')) })).toHaveAttribute('aria-pressed', 'true');
      expect(page.url()).toBe(url);
    },
  );
});

test('export PDF: the preview opens over the export sheet, which keeps its choices', async ({ page, app, t }) => {
  await app.seedSample();
  await app.go('money');
  await openExport(app);
  await choose(app, { what: 'all', format: 'pdf' });
  const url = page.url();
  const sheet = page.locator('dialog[open]:not([data-via])');
  const open = () => submit(app).click();
  await open();
  await expectPreview(app, t('money.export.docTitle'));
  await expectPrinted(app, t('money.export.docTitle'));
  await expectCloses(
    app,
    dialog(page).getByRole('button', { name: exact(t('common.actions.close')) }),
    async () => {
      await open();
      await expectPreview(app, t('money.export.docTitle'));
    },
    async () => {
      await expect(sheet).toBeVisible();
      await expect(sheet.getByRole('radio', { name: exact(t('money.export.format.pdf')) })).toBeChecked();
      await expect(sheet.getByRole('button', { name: exact(t('money.export.what.all')) })).toHaveAttribute('aria-pressed', 'true');
      expect(page.url()).toBe(url);
    },
  );
});
