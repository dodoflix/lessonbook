// Captures the banner's source screenshots into src/ from a running dev server with the sample data.
//   npm run dev        (in another terminal)
//   LESSONBOOK_URL=http://localhost:5173/ node docs/screenshots/capture.mjs
// Called by banner.sh. Needs Playwright's Chromium (npx playwright install chromium).
import { chromium } from '@playwright/test';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_ = process.env.LESSONBOOK_URL ?? 'http://localhost:5173/';
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'src');
const browser = await chromium.launch();

async function session(viewport, scale, colorScheme, steps) {
  const ctx = await browser.newContext({
    viewport, deviceScaleFactor: scale, colorScheme, locale: 'en-US', timezoneId: 'Europe/Istanbul', reducedMotion: 'reduce',
    isMobile: viewport.width < 600, hasTouch: viewport.width < 600,
  });
  const page = await ctx.newPage();
  await page.goto(URL_);
  // Onboarding: keep it local, skip the rest, start with the sample data.
  await page.getByRole('button', { name: /^Continue/ }).click();
  await page.getByRole('button', { name: /This device only/ }).first().click();
  await page.getByRole('button', { name: 'Skip setup', exact: true }).click();
  await page.getByRole('button', { name: /Try sample data/ }).first().click();
  await page.getByText(/Mia Chen/).first().waitFor();
  const shot = async (file) => {
    await page.waitForTimeout(700);
    await page.screenshot({ path: join(OUT, file), type: 'jpeg', quality: 90 });
  };
  await steps(page, shot);
  await ctx.close();
}

const go = (page, path) => page.evaluate((p) => { history.pushState({}, '', new URL(p, document.baseURI)); dispatchEvent(new PopStateEvent('popstate')); }, path);

// The sample data is spread over the last weeks; last month's chart is the full one.
const prevMonth = (page) => page.getByRole('button', { name: /^Previous/ }).click();

await session({ width: 1440, height: 900 }, 1, 'light', async (page, shot) => {
  await shot('desktop-today.jpg');
  await go(page, 'calendar');
  await shot('desktop-calendar.jpg');
  await go(page, 'money');
  await prevMonth(page);
  await shot('desktop-money.jpg');
  await go(page, 'students');
  await page.getByText('Mia Chen').first().click();
  await shot('desktop-student.jpg');
});

for (const [scheme, suffix] of [['light', ''], ['dark', '-dark']]) {
  await session({ width: 390, height: 844 }, 2, scheme, async (page, shot) => {
    await shot(`phone-today${suffix}.jpg`);
    await go(page, 'calendar');
    await shot(`phone-calendar${suffix}.jpg`);
    await go(page, 'money');
    await prevMonth(page);
    await shot(`phone-money${suffix}.jpg`);
    await go(page, 'students');
    await page.getByText('Mia Chen').first().click();
    await shot(`phone-student${suffix}.jpg`);
  });
}
await browser.close();
