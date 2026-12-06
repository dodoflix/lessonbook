import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { type Browser, type BrowserContext, type BrowserContextOptions, type Page, test as base, expect } from '@playwright/test';

import { App } from './app';
import { FakeGoogle } from './google';
import { type Lang, type T, makeT, TAGS } from './i18n';
import { trackShifts } from './quality';

export { expect };

/** Frozen "now": Friday 4 Dec 2026, 10:00 in Istanbul (UTC+3, no DST). */
export const NOW = '2026-12-04T10:00:00+03:00';
export const TODAY = '2026-12-04';

interface Options {
  /** The frozen instant: `Date` reports it all test long. Timers stay real (a faked requestAnimationFrame makes actionability checks flaky). */
  now: string;
  /** Console errors matching these are expected in this test (e.g. a mocked 403). */
  allowedErrors: RegExp[];
}

interface Fixtures {
  app: App;
  lang: Lang;
  t: T;
  isPhone: boolean;
  /** Another browser context with the same options: a second device. Closed automatically. */
  newDevice: (opts?: { google?: FakeGoogle }) => Promise<{ context: BrowserContext; page: Page }>;
  /** Mocked Google account shared by every device created from this fixture, installed on the default context. */
  google: FakeGoogle;
}

export const test = base.extend<Options & Fixtures>({
  now: [NOW, { option: true }],
  // Firefox logs an aborted font download (NS_BINDING_ABORTED) when a context closes mid-load: not an app error.
  allowedErrors: [[/downloadable font: download failed .*status=2152398850/], { option: true }],

  app: async ({ page, t, lang, isPhone }, use) => use(new App(page, t, lang, isPhone)),
  lang: async ({ locale }, use) => use(locale?.startsWith('tr') ? 'tr' : 'en'),
  t: async ({ lang }, use) => use(makeT(lang)),
  isPhone: async ({ viewport }, use) => use((viewport?.width ?? 1280) < 768),

  context: async ({ browser, contextOptions, now, allowedErrors }, use) => {
    const problems: string[] = [];
    const context = await openContext(browser, contextOptions);
    watch(context, problems);
    await context.clock.setFixedTime(new Date(now));
    await use(context);
    await closeContext(context);
    const unexpected = problems.filter((p) => !allowedErrors.some((re) => re.test(p)));
    expect(unexpected, 'console errors / unhandled rejections').toEqual([]);
  },

  page: async ({ page }, use) => {
    page.on('console', (m) => /opfs-sahpool unavailable 7/.test(m.text()) && inMemory.add(page));
    await trackShifts(page);
    await use(page);
  },

  google: async ({ context }, use) => {
    const g = new FakeGoogle();
    await g.install(context);
    await use(g);
  },

  newDevice: async ({ browser, now, allowedErrors, viewport, locale, timezoneId, colorScheme, hasTouch, isMobile, deviceScaleFactor, serviceWorkers, reducedMotion, userAgent, baseURL, google }, use) => {
    const opened: BrowserContext[] = [];
    const problems: string[] = [];
    await use(async (opts = {}) => {
      const context = await openContext(browser, { viewport, locale, timezoneId, colorScheme, hasTouch, isMobile, deviceScaleFactor, serviceWorkers, reducedMotion, userAgent, baseURL });
      opened.push(context);
      watch(context, problems);
      await context.clock.setFixedTime(new Date(now));
      await (opts.google ?? google).install(context);
      const page = await context.newPage();
      page.on('console', (m) => /opfs-sahpool unavailable 7/.test(m.text()) && inMemory.add(page));
      await trackShifts(page);
      return { context, page };
    });
    await Promise.all(opened.map(closeContext));
    expect(problems.filter((p) => !allowedErrors.some((re) => re.test(p))), 'console errors on other devices').toEqual([]);
  },
});

/**
 * WebKit only offers OPFS (what opfs-sahpool needs) in a persistent browser context: a plain `browser.newContext()` is
 * non-persistent and `navigator.storage.getDirectory()` rejects there ("UnknownError: … unknown transient reason").
 * So WebKit contexts live in a throw-away user-data dir, removed by `closeContext`. See e2e/README.md.
 */
async function openContext(browser: Browser, options: BrowserContextOptions): Promise<BrowserContext> {
  const type = browser.browserType();
  if (type.name() !== 'webkit') return muted(await browser.newContext(options));
  const dir = await mkdtemp(join(tmpdir(), 'lessonbook-webkit-'));
  try {
    const context = await type.launchPersistentContext(dir, options);
    profiles.set(context, dir);
    return muted(context);
  } catch (e) {
    await rm(dir, { recursive: true, force: true });
    throw e;
  }
}

/** Silence the app's cues in every engine (the suite plays real Web Audio otherwise): `destination` becomes a 0-gain node in front of the real one. */
async function muted(context: BrowserContext) {
  await context.addInitScript(() => {
    if (typeof BaseAudioContext === 'undefined') return;
    const real = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'destination')?.get;
    if (!real) return;
    const silent = new WeakMap<BaseAudioContext, GainNode>();
    Object.defineProperty(BaseAudioContext.prototype, 'destination', {
      configurable: true,
      get(this: BaseAudioContext) {
        let g = silent.get(this);
        if (!g) {
          g = this.createGain();
          g.gain.value = 0;
          g.connect(real.call(this) as AudioNode);
          silent.set(this, g);
        }
        return g;
      },
    });
  });
  return context;
}

const profiles = new WeakMap<BrowserContext, string>();

async function closeContext(context: BrowserContext) {
  try {
    await context.close();
  } finally {
    const dir = profiles.get(context);
    if (dir) await rm(dir, { recursive: true, force: true });
  }
}

// Safari logs the viewport key it does not know (`interactive-widget=resizes-content` is for Chromium and Firefox): harmless, in every test.
const SAFARI_VIEWPORT = /Viewport argument key "interactive-widget" not recognized/;

function watch(context: BrowserContext, problems: string[]) {
  context.on('console', (m) => m.type() === 'error' && !SAFARI_VIEWPORT.test(m.text()) && problems.push(`console.error: ${m.text()} (${m.location().url})`));
  context.on('weberror', (e) => problems.push(`uncaught: ${e.error()}`));
}

const inMemory = new WeakSet<Page>();

/** The app gave up on OPFS (its last retry logs "opfs-sahpool unavailable 7") and runs on an in-memory database. Valid once `app.ready()` resolved. */
export const isMemory = (page: Page) => inMemory.has(page);

/** Skip the rest of a test that needs data to survive a page load (reload, OAuth redirect) when this browser only offers in-memory storage. */
export function requirePersistence(page: Page) {
  test.skip(isMemory(page), 'in-memory database in this browser: a page load forgets everything');
}

export const isChromium = (b: Browser) => b.browserType().name() === 'chromium';
export { TAGS };
