// The app stores wall-clock dates/times and never UTC: a late-evening lesson in New York must land on the local
// day (UTC is already tomorrow), and a DST change must not move sessions.
import type { Download } from '@playwright/test';

import { exact } from './app';
import { lessonRow, openLog, pickOwner, saveSheet } from './flows';
import { expect, test } from './fixtures';
import { choose } from './ui';

test.describe('America/New_York, 23:30 on Dec 4 (04:30 UTC on Dec 5)', () => {
  test.use({ timezoneId: 'America/New_York', locale: 'en-US', now: '2026-12-04T23:30:00-05:00' });

  test('"today" is the local day', async ({ page, app, t }) => {
    await app.seedSample();
    await expect(page.getByText('Friday, December 4, 2026')).toBeVisible();
    await openLog(app);
    await pickOwner(app, 'Oliver');
    await expect(app.sheet.getByRole('button', { name: exact(t('common.days.today')) })).toHaveAttribute('aria-pressed', 'true');
    await app.sheet.getByRole('button', { name: exact(t('capture.log.time')) }).click();
    await expect(app.sheet.getByLabel(t('capture.log.time'), { exact: true })).toHaveValue('23:30'); // local time, not 04:30Z
    await saveSheet(app);
    await expect(lessonRow(app, 'Oliver Smith').first()).toBeVisible();
    await app.go('students');
    await page.getByRole('link', { name: /Oliver Smith/ }).first().click();
    // "Today" is relative to the local date (Dec 4); a UTC date would have made it "Tomorrow".
    await expect(page.getByRole('main').last().getByText(`${t('common.days.today')} · 1h`)).toBeVisible();
  });
});

test.describe('America/New_York across the November DST change', () => {
  // Sunday 1 Nov 2026 00:30 EDT; clocks go back at 02:00.
  test.use({ timezoneId: 'America/New_York', locale: 'en-US', now: '2026-11-01T00:30:00-04:00' });

  test('weekly sessions keep their wall-clock time before and after the change; a 1:30 AM session exports as floating time', async ({ page, app, t }) => {
    await app.seedSample();
    await expect(page.getByText('Sunday, November 1, 2026')).toBeVisible();
    await app.go('calendar');
    const noah = () => page.getByRole('main').getByRole('button', { name: /^Noah Johnson( |$)/, description: /^5:00 PM ?[–-] ?5:30 PM/ });
    await expect(noah()).toBeVisible(); // Fri Oct 30 (EDT)
    await page.getByRole('button', { name: t('calendar.nextWeek') }).click();
    await expect(noah()).toBeVisible(); // Fri Nov 6 (EST): still 5 PM
    await page.getByRole('button', { name: t('calendar.prevWeek') }).click();

    await page.getByRole('main').getByRole('button', { name: exact(t('calendar.schedule')) }).click();
    await expect(app.sheet).toBeVisible();
    await choose(page, t('capture.owner.title'), 'Mia Chen', undefined, app.sheet);
    await app.sheet.getByLabel(t('calendar.form.startTime'), { exact: true }).fill('01:30');
    await saveSheet(app);
    await expect(page.getByRole('main').getByRole('button', { name: /^Mia Chen( |$)/, description: /^1:30 AM ?[–-] ?2:30 AM/ })).toBeVisible();

    const [download]: [Download, void] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: t('calendar.export') }).click()]);
    const chunks: Buffer[] = [];
    for await (const c of (await download.createReadStream())!) chunks.push(Buffer.from(c as Uint8Array));
    const ics = Buffer.concat(chunks).toString('utf8').replace(/\r\n /g, '');
    expect(ics).toContain('DTSTART:20261101T013000');
    expect(ics).toContain('DTEND:20261101T023000');
    expect(ics).toMatch(/DTSTART:\d{8}T170000\r\n/);
  });
});
