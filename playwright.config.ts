import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4799);
const dist = process.env.E2E_DIST ?? 'dist-e2e';
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 };
const desktop = { viewport: { width: 1280, height: 800 } };
// Only where the browser supports it (Firefox has no `isMobile`).
const mobile = { ...phone, isMobile: true };
// Real device descriptors for the touch projects. Animations run (double-tap and tap-through bugs only exist with them).
const touch = { reducedMotion: 'no-preference' } as const;
// Each family of specs runs only in its own projects.
const functional = { testIgnore: ['touch/**', 'scroll.spec.ts'] };
const touchSpecs = { testMatch: ['touch/*.spec.ts', 'print.spec.ts'] };
const landscapeSpecs = { testMatch: ['touch/layout.spec.ts', 'touch/shell.spec.ts'] };
const ipadSpecs = { testMatch: ['touch/sheets.spec.ts', 'touch/layout.spec.ts', 'print.spec.ts'] };
const scrollSpecs = { testMatch: 'scroll.spec.ts' };

// The suite runs against the production build under /lessonbook/ (`npm run build:e2e`), exactly as Pages serves it.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 4 : undefined,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : [['list'], ['html', { open: 'never' }]],
  timeout: 45_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL: `http://localhost:${port}/lessonbook/`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Deterministic by default; individual specs override (language, time zone, colour scheme).
    locale: 'en-US',
    timezoneId: 'Europe/Istanbul',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    // Google and Drive are mocked with page.route, which cannot see requests a service worker handles.
    // The PWA spec opts back in.
    serviceWorkers: 'block',
    permissions: [],
  },
  projects: [
    { name: 'chromium-phone', use: { ...devices['Desktop Chrome'], ...mobile, browserName: 'chromium' }, ...functional },
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop }, ...functional },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'], ...desktop }, ...functional },
    { name: 'webkit-phone', use: { ...devices['Desktop Safari'], ...mobile, browserName: 'webkit' }, ...functional },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop }, ...functional },
    // Touch: real devices (iPhone = WebKit, Pixel = Chromium), portrait and landscape.
    { name: 'ios-touch', use: { ...devices['iPhone 15'], ...touch }, ...touchSpecs },
    { name: 'android-touch', use: { ...devices['Pixel 7'], ...touch }, ...touchSpecs },
    { name: 'ios-landscape', use: { ...devices['iPhone 15 landscape'], viewport: { width: 932, height: 430 }, ...touch }, ...landscapeSpecs },
    { name: 'android-landscape', use: { ...devices['Pixel 7 landscape'], ...touch }, ...landscapeSpecs },
    // iPad Safari: touch tablets get the wide layout (centred dialogs) but still a coarse pointer and an on-screen keyboard.
    { name: 'ipad-touch', use: { ...devices['iPad Pro 11'], ...touch }, ...ipadSpecs },
    { name: 'ipad-landscape', use: { ...devices['iPad Pro 11 landscape'], ...touch }, ...ipadSpecs },
    // Desktop scrolling on every engine; the spec sets its own window sizes.
    { name: 'scroll-desktop-chromium', use: { ...devices['Desktop Chrome'], ...desktop }, ...scrollSpecs },
    { name: 'scroll-desktop-firefox', use: { ...devices['Desktop Firefox'], ...desktop }, ...scrollSpecs },
    { name: 'scroll-desktop-webkit', use: { ...devices['Desktop Safari'], ...desktop }, ...scrollSpecs },
  ],
  webServer: {
    command: `node scripts/serve-dist.mjs ${dist} ${port}`,
    url: `http://localhost:${port}/lessonbook/`,
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
