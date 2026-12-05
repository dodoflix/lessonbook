import type { Download, Locator, Page } from '@playwright/test';

import { type App, exact, has } from './app';
import { closeSheet, confirmDeletion, lessonRow, openLog, pickOwner, saveSheet } from './flows';
import { expect, test } from './fixtures';
import { esc, time } from './format';
import { expectOn, pickRadio } from './ui';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
  await app.go('calendar');
});

/**
 * A session card/block by owner, optional time range and state, in the week grid and the agenda alike.
 * The visible text (owner, time) is the button's name; range, state and overlap note are its description.
 */
function session(app: App, name: string, o: { from?: string; to?: string; state?: string; untimed?: boolean } = {}): Locator {
  const range = o.from && o.to ? `${esc(time(o.from, app.lang))} ?[–-] ?${esc(time(o.to, app.lang))}` : o.untimed ? '[^,–-]*' : '.*'; // untimed: just a duration, no time range
  return app.page.getByRole('main').getByRole('button', { name: new RegExp(`^${esc(name)}( |$)`), description: new RegExp(`^${range}, ${o.state ? esc(o.state) : '.*'}(, .*)?$`) });
}

const nextWeek = (app: App) => app.page.getByRole('button', { name: app.t('calendar.nextWeek') }).click();
const prevWeek = (app: App) => app.page.getByRole('button', { name: app.t('calendar.prevWeek') }).click();

/** The Log button's sheet, with `who` chosen. */
async function openPlan(app: App, who: string) {
  await openLog(app);
  await pickOwner(app, who);
}

/** Pick a custom date in the log sheet; a future date turns it into a plan (the sheet asks for a time). */
async function planOn(app: App, date: string) {
  await app.sheet.getByRole('button', { name: exact(app.t('capture.log.date')) }).click();
  await app.sheet.getByLabel(app.t('capture.log.date'), { exact: true }).last().fill(date);
  await expect(app.sheet.getByRole('heading', { name: app.t('capture.log.titlePlan') })).toBeVisible();
}

const planned = (app: App) => app.sheet.getByRole('button', { name: exact(app.t('capture.log.plan')) });

const when = (app: App) => ({
  time: app.sheet.getByLabel(app.t('calendar.form.startTime'), { exact: true }),
  save: app.sheet.getByRole('button', { name: exact(app.t('common.actions.save')) }),
});

test('week navigation, today button and the agenda/week switch', async ({ page, app, t, isPhone }) => {
  await expect(page.getByRole('heading', { level: 1, name: t('calendar.title') })).toBeVisible();
  await expect(page.getByText(/December 2026|Aralık 2026/)).toBeVisible();
  await expect(session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') })).toBeVisible();
  const todayBtn = page.getByRole('button', { name: exact(t('common.days.today')) });
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'true'); // a selected chip while on the current week, never a disabled button
  await nextWeek(app);
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'false');
  await expect(session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') })).toBeVisible(); // the series continues next Friday
  await expect(session(app, 'Mia Chen', { state: t('calendar.state.upcoming') })).toBeVisible();
  await todayBtn.click();
  await expect(todayBtn).toHaveAttribute('aria-pressed', 'true');
  await prevWeek(app);
  await expect(session(app, 'Mia Chen', { state: t('calendar.state.done') })).toBeVisible(); // past lessons show as done
  await todayBtn.click();

  if (isPhone) {
    // Phones only have the agenda: a day strip with session counts and a list per day.
    await expect(page.getByRole('radio', { name: exact(t('calendar.view.week')) })).toHaveCount(0);
    await expect(page.getByRole('button', { description: has(t('calendar.sessionCount', { count: 1 })) }).first()).toBeVisible();
  } else {
    await pickRadio(page.getByRole('radio', { name: exact(t('calendar.view.agenda')) }));
    await expect(page.getByRole('button', { description: has(t('calendar.sessionCount', { count: 1 })) }).first()).toBeVisible();
    await pickRadio(page.getByRole('radio', { name: exact(t('calendar.view.week')) }));
  }
});

test('plan a one-off session from the Log button', async ({ app, t }) => {
  await openLog(app);
  await expect(planned(app)).toHaveCount(0); // logging until the date is in the future
  await pickOwner(app, 'Mia Chen');
  await planOn(app, '2026-12-05');
  await expect(planned(app)).toBeEnabled();
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.topic') })).toHaveCount(0); // lesson-only fields are gone
  await app.sheet.getByLabel(t('capture.log.time'), { exact: true }).fill('12:00');
  await app.sheet.getByRole('button', { name: '1h', exact: true }).click();
  await planned(app).click();
  await expect(app.sheet).toHaveCount(0);
  await expect(session(app, 'Mia Chen', { from: '12:00', to: '13:00', state: t('calendar.state.upcoming') })).toBeVisible();
  // It is a one-off: next week has no Mia session at that time.
  await nextWeek(app);
  await expect(session(app, 'Mia Chen', { from: '12:00', to: '13:00' })).toHaveCount(0);
});

test('plan a weekly series on several weekdays with an end date from the Log button', async ({ app, t, lang }) => {
  await openPlan(app, 'Zeynep Kaya');
  await planOn(app, '2026-12-05'); // a Saturday
  await app.sheet.getByLabel(t('capture.log.time'), { exact: true }).fill('09:00');
  await app.sheet.getByRole('switch', { name: exact(t('capture.log.repeat')) }).click();
  const day = (d: number) => app.sheet.getByRole('button', { name: exact(new Date(2026, 11, d).toLocaleDateString(lang === 'en' ? 'en-US' : 'tr-TR', { weekday: 'short' })) });
  await expect(day(5)).toHaveAttribute('aria-pressed', 'true'); // the date's weekday is preselected
  await day(6).click();
  await expect(day(6)).toHaveAttribute('aria-pressed', 'true');
  await app.sheet.getByRole('button', { name: exact(t('calendar.form.endsOn')) }).click(); // end date appears (12 weeks by default)
  await expect(app.sheet.getByLabel(t('calendar.form.endsOn'), { exact: true })).toHaveAttribute('type', 'date');
  await app.sheet.getByLabel(t('calendar.form.endsOn'), { exact: true }).fill('2026-12-13'); // ends after the second weekend
  await planned(app).click();
  await expect(app.sheet).toHaveCount(0);

  const zeynep = () => session(app, 'Zeynep Kaya', { from: '09:00', to: '10:00', state: t('calendar.state.upcoming') });
  await expect(zeynep()).toHaveCount(2); // Sat Dec 5 + Sun Dec 6
  await nextWeek(app);
  await expect(zeynep()).toHaveCount(2); // Sat Dec 12 + Sun Dec 13 (the last day)
  await nextWeek(app);
  await expect(zeynep()).toHaveCount(0); // ended
});

test('a weekly lesson logged for today starts its series and completes today\'s session', async ({ app, t }) => {
  await openPlan(app, 'Zeynep Kaya');
  await app.sheet.getByRole('button', { name: exact(t('capture.log.time')) }).click();
  await app.sheet.getByLabel(t('capture.log.time'), { exact: true }).fill('09:00'); // before the frozen 10:00: logged, not planned
  await app.sheet.getByRole('switch', { name: exact(t('capture.log.repeat')) }).click();
  await saveSheet(app);
  await expect(session(app, 'Zeynep Kaya', { from: '09:00', to: '10:00', state: t('calendar.state.done') })).toHaveCount(1); // today's lesson, not a duplicate session
  await nextWeek(app);
  await expect(session(app, 'Zeynep Kaya', { from: '09:00', to: '10:00', state: t('calendar.state.upcoming') })).toBeVisible();
});

test('the Calendar has no separate schedule button', async ({ page, t }) => {
  await expect(page.getByRole('main').getByRole('button', { name: /^(Schedule|Planla)$/ })).toHaveCount(0);
  await expect(page.getByRole('main').getByRole('button', { name: t('calendar.export') })).toBeVisible();
});

test('overlapping sessions warn while planning and carry a badge afterwards', async ({ page, app, t }) => {
  await openPlan(app, 'Mia Chen');
  await app.sheet.getByRole('button', { name: exact(t('capture.log.time')) }).click();
  const start = app.sheet.getByLabel(t('capture.log.time'), { exact: true });
  await start.fill('17:15'); // later today: a plan. Noah Johnson is 17:00–17:30 today
  const note = app.sheet.getByRole('alert');
  await expect(note).toContainText('Noah Johnson');
  await expect(note).toContainText(time('17:00', app.lang).replace(/\s/g, ' ').slice(0, 4));
  await start.fill('19:00');
  await expect(app.sheet.getByRole('alert')).toHaveCount(0);
  await start.fill('17:15');
  await planned(app).click(); // a warning, never a block
  await expect(app.sheet).toHaveCount(0);
  const mia = session(app, 'Mia Chen', { from: '17:15', to: '18:15' });
  const noah = session(app, 'Noah Johnson', { from: '17:00', to: '17:30' });
  await expect(mia).toBeVisible();
  await expect(noah).toBeVisible();
  // Both views expose the overlap in the session's accessible description (time range, state, then the overlap note).
  const overlaps = (name: string, from: string, to: string) =>
    page.getByRole('main').getByRole('button', { name: new RegExp(`^${esc(name)}( |$)`), description: new RegExp(`^${esc(time(from, app.lang))} ?[–-] ?${esc(time(to, app.lang))}, [^,]+, ${esc(t('calendar.conflict.badge'))}$`) });
  await expect(overlaps('Mia Chen', '17:15', '18:15')).toBeVisible();
  await expect(overlaps('Noah Johnson', '17:00', '17:30')).toBeVisible();
  // A session without an overlap has no such suffix.
  await expect(session(app, 'Defne Arslan').first()).not.toHaveAccessibleDescription(has(t('calendar.conflict.badge')));
  if (app.isPhone) {
    // Agenda cards also carry a visible "Overlaps" badge.
    await expect(page.getByRole('main').getByText(t('calendar.conflict.badge'), { exact: true })).toHaveCount(2);
  } else {
    // The week grid lays overlapping sessions side by side instead of on top of each other.
    const [a, b] = await Promise.all([mia.boundingBox(), noah.boundingBox()]);
    expect(a && b && (a.x + a.width <= b.x + 1 || b.x + b.width <= a.x + 1), 'overlapping sessions share the day column side by side').toBe(true);
  }
});

test('reschedule moves one session only', async ({ page, app, t }) => {
  await session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') }).click();
  await expect(app.sheet.getByRole('heading', { name: 'Noah Johnson' })).toBeVisible();
  await app.sheet.getByRole('button', { name: exact(t('calendar.session.reschedule')) }).click();
  await expect(app.sheet.getByText(t('calendar.session.rescheduleHint'))).toBeVisible();
  await when(app).time.fill('18:00');
  await saveSheet(app);
  await expect(session(app, 'Noah Johnson', { from: '18:00', to: '18:30' })).toBeVisible();
  await expect(session(app, 'Noah Johnson', { from: '17:00', to: '17:30' })).toHaveCount(0);
  await nextWeek(app);
  await expect(session(app, 'Noah Johnson', { from: '17:00', to: '17:30' })).toBeVisible(); // the series is untouched
});

test('cancel and restore a session', async ({ page, app, t }) => {
  await session(app, 'Defne Arslan', { state: t('calendar.state.upcoming') }).click();
  await app.sheet.getByRole('button', { name: exact(t('calendar.session.cancel')) }).click();
  await expect(app.sheet.getByText(t('calendar.cancel.plainHint'))).toBeVisible();
  await expect(app.sheet.getByText(t('calendar.cancel.noShowHint'))).toBeVisible();
  await app.sheet.getByRole('button', { name: exact(t('calendar.cancel.plain')) }).click();
  await expect(app.sheet).toHaveCount(0);
  const cancelled = session(app, 'Defne Arslan', { state: t('calendar.state.cancelled') });
  await expect(cancelled).toBeVisible();
  await expect(session(app, 'Defne Arslan', { state: t('calendar.state.upcoming') })).toHaveCount(0);
  await cancelled.click();
  await expect(app.sheet.getByRole('button', { name: exact(t('calendar.restore')) })).toBeVisible(); // primary action of a cancelled session
  await app.sheet.getByRole('button', { name: exact(t('calendar.restore')) }).click();
  await expect(app.sheet).toHaveCount(0);
  await expect(session(app, 'Defne Arslan', { state: t('calendar.state.upcoming') })).toBeVisible();
  // Cancelling does not charge or log anything.
  await app.go('students');
  await page.getByRole('link', { name: has('Defne Arslan') }).first().click();
  await expect(page.getByRole('button', { name: has(t('people.lessons.cancelled')) })).toHaveCount(0);
});

test('a cancelled-as-no-show session is logged and charged', async ({ page, app, t }) => {
  await session(app, 'Defne Arslan', { state: t('calendar.state.upcoming') }).click();
  await app.sheet.getByRole('button', { name: exact(t('calendar.session.cancel')) }).click();
  await app.sheet.getByRole('button', { name: exact(t('calendar.cancel.noShow')) }).click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleNew') })).toBeVisible();
  await expectOn(app.sheet.getByRole('radio', { name: exact(t('capture.status.no_show')) }));
  await saveSheet(app);
  await expect(session(app, 'Defne Arslan', { state: t('calendar.state.no_show') })).toBeVisible();
});

test('edit a series from a date leaves earlier sessions alone', async ({ page, app, t }) => {
  await nextWeek(app);
  await session(app, 'Noah Johnson', { from: '17:00', to: '17:30' }).click(); // Dec 11
  await app.sheet.getByRole('button', { name: exact(t('calendar.session.editSeries')) }).click();
  await expect(app.sheet.getByText(t('calendar.series.from', { date: 'Dec 11, 2026' }).replace('Dec 11, 2026', ''), { exact: false })).toBeVisible();
  await when(app).time.fill('18:00');
  await saveSheet(app);
  await expect(session(app, 'Noah Johnson', { from: '18:00', to: '18:30' })).toBeVisible(); // Dec 11 moved
  await prevWeek(app);
  await expect(session(app, 'Noah Johnson', { from: '17:00', to: '17:30' })).toBeVisible(); // Dec 4 untouched
  await nextWeek(app);
  await nextWeek(app);
  await expect(session(app, 'Noah Johnson', { from: '18:00', to: '18:30' })).toBeVisible(); // and the change applies to the rest
});

test('ending a series removes later sessions and keeps past lessons', async ({ page, app, t }) => {
  await nextWeek(app);
  await confirmDeletion(app, await openSessionAndGet(app, 'Noah Johnson', t('calendar.session.endSeries')), t('calendar.end.action'));
  await expect(app.sheet).toHaveCount(0);
  await expect(session(app, 'Noah Johnson')).toHaveCount(0); // Dec 11 is gone
  await nextWeek(app);
  await expect(session(app, 'Noah Johnson')).toHaveCount(0);
  await prevWeek(app);
  await prevWeek(app);
  await expect(session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') })).toBeVisible(); // today's session is before the end date? it is kept
  await prevWeek(app);
  await expect(session(app, 'Noah Johnson')).toBeVisible(); // lessons already logged stay (done, no-show or cancelled that week)
  await app.go('students');
  await page.getByRole('link', { name: has('Noah Johnson') }).first().click();
  await expect(page.getByRole('heading', { name: t('people.lessons.title') })).toBeVisible();
});

async function openSessionAndGet(app: App, name: string, button: string) {
  await session(app, name).first().click();
  return app.sheet.getByRole('button', { name: exact(button) });
}

test('complete a session from Up next on Today', async ({ page, app, t }) => {
  await app.go('today');
  const upNext = page.getByRole('button', { name: has('Noah Johnson') }).first();
  await expect(page.getByRole('heading', { level: 2, name: t('calendar.upNext.title') })).toBeVisible();
  await upNext.click();
  // The session sheet offers Complete; it opens the logger prefilled from the session.
  await app.sheet.getByRole('button', { name: exact(t('calendar.complete')) }).click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleNew') })).toBeVisible();
  await expect(app.sheet.getByRole('button', { name: '30m', exact: true })).toBeVisible();
  await expectOn(app.sheet.getByRole('button', { name: '30m', exact: true }));
  await expect(app.sheet.getByLabel(t('capture.log.time'), { exact: true })).toHaveValue('17:00');
  await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill('Scales');
  await saveSheet(app);
  await expect(lessonRow(app, 'Noah Johnson').first()).toBeVisible();
  await app.go('calendar');
  await expect(session(app, 'Noah Johnson', { state: t('calendar.state.done') })).toBeVisible();
});

test('the .ics export is a valid floating-time calendar of the schedule', async ({ page, app, t, lang }) => {
  // Cancel one Friday so an EXDATE is written too.
  await nextWeek(app);
  await session(app, 'Noah Johnson').click();
  await app.sheet.getByRole('button', { name: exact(t('calendar.session.cancel')) }).click();
  await app.sheet.getByRole('button', { name: exact(t('calendar.cancel.plain')) }).click();
  await expect(app.sheet).toHaveCount(0);

  const [download]: [Download, void] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: t('calendar.export') }).click()]);
  expect(download.suggestedFilename()).toBe('lessonbook-schedule.ics');
  const ics = await streamToString(await download.createReadStream());
  expect(ics).toMatch(/^BEGIN:VCALENDAR\r\nVERSION:2\.0\r\n/);
  expect(ics).toContain('PRODID:-//Lessonbook//Schedule//EN');
  expect(ics.trimEnd().endsWith('END:VCALENDAR')).toBe(true);
  expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(ics.match(/END:VEVENT/g)?.length);
  const unfolded = ics.replace(/\r\n /g, '');
  expect(unfolded).toContain('SUMMARY:Noah Johnson – Piano');
  expect(unfolded).toContain('RRULE:FREQ=WEEKLY;BYDAY=FR');
  expect(unfolded).toMatch(/DTSTART:\d{8}T170000\r\n/); // floating: no Z, no TZID
  expect(unfolded).toMatch(/DTEND:\d{8}T173000\r\n/);
  expect(unfolded).toContain('EXDATE:20261211T170000'); // the cancelled Friday
  expect(unfolded).not.toMatch(/DTSTART;TZID|DTSTART:\d{8}T\d{6}Z/);
  expect(lang).toBeTruthy();
});

async function streamToString(s: NodeJS.ReadableStream | null): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const c of s ?? []) chunks.push(Buffer.from(c as Uint8Array));
  return Buffer.concat(chunks).toString('utf8');
}

test('closing a session sheet with Esc changes nothing', async ({ page, app, t }) => {
  await session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') }).click();
  await closeSheet(app);
  await expect(session(app, 'Noah Johnson', { state: t('calendar.state.upcoming') })).toBeVisible();
});

test('a lesson logged with the Log button shows in the week and the agenda, and opens for editing', async ({ page, app, t }) => {
  await openLog(app); // no scheduled session today for Oliver: an ad hoc lesson, no start time
  await pickOwner(app, 'Oliver');
  await saveSheet(app);
  await openLog(app); // Zeynep at 08:30, before the frozen 10:00: logged, not planned
  await pickOwner(app, 'Zeynep');
  await app.sheet.getByRole('button', { name: exact(t('capture.log.time')) }).click();
  const start = app.sheet.getByRole('textbox', { name: t('capture.log.time') }).or(app.sheet.getByLabel(t('capture.log.time'), { exact: true }));
  await start.first().fill('08:30');
  await saveSheet(app);

  const done = t('calendar.state.done');
  const views = app.isPhone ? [null] : ['week', 'agenda'];
  for (const view of views) {
    if (view) await pickRadio(page.getByRole('radio', { name: exact(t(`calendar.view.${view}`)) }));
    await expect(session(app, 'Oliver Smith', { state: done, untimed: true })).toBeVisible();
    await expect(session(app, 'Zeynep Kaya', { from: '08:30', to: '09:30', state: done })).toBeVisible();
  }
  await session(app, 'Oliver Smith', { state: done, untimed: true }).click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleEdit') })).toBeVisible();
  await closeSheet(app);
});
