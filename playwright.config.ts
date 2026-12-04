import { defineConfig, devices } from '@playwright/test';

const port = Number(process.env.E2E_PORT ?? 4799);
const dist = process.env.E2E_DIST ?? 'dist-e2e';
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, deviceScaleFactor: 2 };
const desktop = { viewport: { width: 1280, height: 800 } };
// Only where the browser supports it (Firefox has no `isMobile`).
const mobile = { ...phone, isMobile: true };

// The suite runs against the production build under /lessonbook/ (`npm run build:e2e`), exactly as Pages serves it.
export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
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
    { name: 'chromium-phone', use: { ...devices['Desktop Chrome'], ...mobile, browserName: 'chromium' } },
    { name: 'chromium-desktop', use: { ...devices['Desktop Chrome'], ...desktop } },
    { name: 'firefox-desktop', use: { ...devices['Desktop Firefox'], ...desktop } },
    { name: 'webkit-phone', use: { ...devices['Desktop Safari'], ...mobile, browserName: 'webkit' } },
    { name: 'webkit-desktop', use: { ...devices['Desktop Safari'], ...desktop } },
  ],
  webServer: {
    command: `node scripts/serve-dist.mjs ${dist} ${port}`,
    url: `http://localhost:${port}/lessonbook/`,
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
