import type { Page } from '@playwright/test';

import { expect, test } from './fixtures';

// Service workers on: this is the one spec that needs them (the rest blocks them so page.route can mock Google).
test.use({ serviceWorkers: 'allow' });

const precached = (page: Page) =>
  page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat());

const controlled = (page: Page) => page.evaluate(() => !!navigator.serviceWorker.controller);

test('manifest is valid and installable', async ({ page, request, app }) => {
  await app.open();
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const res = await request.get(href!);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toContain('manifest');
  const m = await res.json();
  expect(m).toMatchObject({ id: '/lessonbook/', start_url: '/lessonbook/', scope: '/lessonbook/', display: 'standalone', name: 'Lessonbook' });
  expect(m.background_color).toBeTruthy();
  expect(m.theme_color).toBeTruthy();
  const sizes = m.icons.map((i: { sizes: string; purpose?: string }) => `${i.sizes}${i.purpose ? `:${i.purpose}` : ''}`);
  expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512', '512x512:maskable']));
  for (const icon of m.icons as { src: string; type: string }[]) {
    const r = await request.get(new URL(icon.src, res.url()).href);
    expect(r.status(), icon.src).toBe(200);
    expect(r.headers()['content-type']).toBe(icon.type);
  }
  await expect(page.locator('meta[name="theme-color"]').first()).toHaveAttribute('content', /#/);
});

test('the sqlite wasm is precached and served as application/wasm', async ({ page, request, app }) => {
  await app.open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await expect
    .poll(async () => (await precached(page)).some((u) => u.endsWith('.wasm')), { message: 'the precache holds the sqlite wasm' })
    .toBe(true);
  const wasm = (await precached(page)).find((u) => u.endsWith('.wasm'))!;
  expect((await request.get(wasm)).headers()['content-type']).toBe('application/wasm');
});

test('the service worker takes control and the app reloads and deep-links offline', async ({ page, context, app, t, browserName }) => {
  // Playwright's WebKit cannot serve a service-worker-controlled page while setOffline(true): offline start is not assertable there.
  test.skip(browserName === 'webkit', 'offline navigation under a service worker is unsupported in Playwright WebKit');
  await app.seedEmpty();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await app.ready();
  expect(await controlled(page), 'service worker controls the page after reload').toBe(true);

  await context.setOffline(true);
  await page.reload();
  await app.ready();
  await app.expectShell();

  // A deep link that is not a file on the server is answered by the SPA fallback from the precache.
  await page.goto('students');
  await app.ready();
  await expect(page.getByRole('heading', { name: t('common.tabs.students') }).first()).toBeVisible();
  await page.goto('settings');
  await app.ready();
  await expect(page.getByRole('heading', { name: t('common.tabs.settings') }).first()).toBeVisible();
  await context.setOffline(false);
});

test('a waiting service worker shows the update toast; Reload activates it', async ({ page, context, app, t, baseURL, browserName }) => {
  await app.open();
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await app.ready();
  await expect(page.getByRole('alert').filter({ hasText: t('ui.update.title') })).toHaveCount(0);

  // The test server serves a byte-different sw.js to this context only: "a new deploy".
  await context.addCookies([{ name: 'e2e-sw-bump', value: '1', url: baseURL! }]);
  // Await update(): left pending, Firefox rejects it with an InvalidStateError when Reload unloads the page (a console error with no stack).
  await page.evaluate(async () => {
    await (await navigator.serviceWorker.getRegistration())!.update();
  });
  const toast = page.getByRole('alert').filter({ hasText: t('ui.update.title') });
  await expect(toast).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('html')).toHaveAttribute('data-update', '1');

  // Playwright's WebKit build leaves the skipWaiting activation hanging, so the reload half is checked elsewhere.
  test.info().annotations.push({ type: 'webkit', description: 'update activation after Reload not asserted (SW stays activating in Playwright WebKit)' });
  if (browserName === 'webkit') return;
  const reloaded = page.waitForEvent('load');
  await toast.getByRole('button', { name: t('ui.update.reload') }).click();
  await reloaded;
  await app.ready();
  await expect(page.getByRole('alert').filter({ hasText: t('ui.update.title') })).toHaveCount(0);
  expect(await controlled(page)).toBe(true);
});
