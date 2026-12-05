/**
 * Does every screen show the same, correct numbers? One hand-computed account (see `integritySeed` / `FIGURES` in
 * snapshot.ts: lesson blocks, per-student and whole-group billing, a no-show, a cancellation, a rate change, an archived
 * student with a balance, a series that ended, a rescheduled and a cancelled session) is restored through Settings, then
 * Earnings, accounts, people, Today, Calendar, exports and backups are read back in English and Turkish.
 */
import { readFileSync } from 'node:fs';

import type { Locator } from '@playwright/test';

import { App, exact, has } from './app';
import { exportFile, openExport } from './exports';
import { closeSheet, confirmChange, openLog, saveSheet } from './flows';
import { expect, test } from './fixtures';
import { addDays, date, esc, money, parseCsv, time, weekday } from './format';
import { type Lang, TAGS } from './i18n';
import { FIGURES, integritySeed } from './snapshot';
import { pickRadio } from './ui';

for (const locale of ['en-US', 'tr-TR'] as const) {
  test.describe(`data integrity (${locale})`, () => {
    test.use({ locale });

    const main = (app: App) => app.page.getByRole('main');
    const cur = (lang: Lang) => (lang === 'tr' ? 'TRY' : 'USD');
    const dur = (min: number, lang: Lang) => `${Math.floor(min / 60) ? `${Math.floor(min / 60)}${lang === 'tr' ? ' sa' : 'h'}` : ''}${min % 60 ? `${Math.floor(min / 60) ? ' ' : ''}${min % 60}${lang === 'tr' ? ' dk' : 'm'}` : ''}`;
    const stat = (app: App, key: string): Locator => main(app).getByText(app.t(key), { exact: true }).last().locator('..');
    const period = (app: App, p: 'week' | 'month' | 'year') => pickRadio(app.page.getByRole('radio', { name: exact(app.t(`money.period.${p}`)) }));
    const step = (app: App, p: 'week' | 'month' | 'year', dir: 'prev' | 'next') => app.page.getByRole('button', { name: exact(app.t(`money.nav.${dir}`, { period: app.t(`money.period.${p}`).toLowerCase() })) });
    const section = (app: App, titleKey: string) => main(app).locator('section').filter({ has: app.page.getByRole('heading', { level: 2, name: exact(app.t(titleKey)) }) });

    test.beforeEach(async ({ app, lang }) => {
      await app.seedEmpty();
      await app.restore(integritySeed(lang));
    });

    /** Earned / received / time / lessons of the period on screen, against the hand-computed figures. */
    async function expectPeriod(app: App, lang: Lang, f: { earned: number; received: number; minutes: number; lessons: number }) {
      const m = (c: number) => money(c, cur(lang), lang);
      await expect(stat(app, 'money.summary.earned')).toContainText(m(f.earned));
      await expect(stat(app, 'money.summary.received')).toContainText(m(f.received));
      await expect(stat(app, 'money.summary.hours')).toContainText(dur(f.minutes, lang));
      await expect(stat(app, 'money.summary.hours')).toContainText(app.t('money.summary.lessons', { count: f.lessons }));
    }

    test('Earnings: week, month, year and the neighbours all add up, and the bars sit on the right days', async ({ app, t, lang }) => {
      await app.go('money');
      const m = (c: number) => money(c, cur(lang), lang);
      const bar = (label: string, cents: number) => main(app).getByRole('img', { name: t('money.chart.bar', { label, amount: m(cents) }) });

      // December (the default): 9 lessons (the block counts as 2, the three-lesson block as 3; the no-show earns but is not taught).
      await expectPeriod(app, lang, FIGURES.december);
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding));
      await expect(bar(t('money.chart.week', { n: 1 }), 43500)).toBeVisible(); // 1–6 Dec holds every December lesson

      // The current week reaches back into November: Monday 30 Nov counts here and in November, not in December.
      await period(app, 'week');
      await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-11-30', lang)} – ${date('2026-12-06', lang)}` })).toBeVisible();
      await expectPeriod(app, lang, FIGURES.week);
      for (const [wd, cents] of Object.entries(FIGURES.weekBars)) {
        if (cents) await expect(bar(weekday(addDays('2026-11-29', Number(wd)), lang, 'short'), cents)).toBeVisible();
      }
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding)); // owed is all-time, whatever the period

      // Week after: nothing yet (the planned sessions are not earnings). Week before: only Tuesday 24 Nov.
      await step(app, 'week', 'next').click();
      await expectPeriod(app, lang, { earned: 0, received: 0, minutes: 0, lessons: 0 });
      await expect(main(app).getByText(t('money.chart.empty'))).toBeVisible();
      await step(app, 'week', 'prev').click();
      await step(app, 'week', 'prev').click();
      await expectPeriod(app, lang, { earned: 5000, received: 0, minutes: 60, lessons: 1 });

      // November: the rate change shows (10 Nov at the old $45, 24 Nov at $50).
      await period(app, 'month');
      await step(app, 'month', 'prev').click();
      await expectPeriod(app, lang, FIGURES.november);

      // 2026 and 2025: the year edge falls between 20 Dec 2025 and the January lesson.
      await period(app, 'year');
      await expectPeriod(app, lang, FIGURES.y2026);
      for (const cents of [2917, 3000, 20500, 43500]) await expect(main(app).getByRole('img', { name: has(m(cents)) })).toHaveCount(1); // Jan (2916.67 rounded), Oct, Nov, Dec
      await step(app, 'year', 'prev').click();
      await expect(main(app).getByRole('heading', { level: 2, name: '2025' })).toBeVisible();
      await expectPeriod(app, lang, FIGURES.y2025);
      await step(app, 'year', 'next').click();
      await step(app, 'year', 'next').click();
      await expectPeriod(app, lang, { earned: 0, received: 0, minutes: 0, lessons: 0 });
    });

    test('Earnings: who owes what, the per-account breakdown and the payments list', async ({ app, t, lang, page }) => {
      await app.go('money');
      const m = (c: number) => money(c, cur(lang), lang);

      // Unpaid: every positive balance, biggest first; the credit of Mert (30.00) and the per-student group are not listed.
      const unpaid = section(app, 'money.owes.title');
      const rows = unpaid.getByRole('link');
      const owing: [string, number][] = [['Ece Şahin', 23000], ['Can Öz', 11417], ['Ali Çelik', 9000], ['IELTS Akşam', 7000], ['Deniz Aydın', 4000]];
      await expect(rows).toHaveCount(5);
      for (const [i, [name, cents]] of owing.entries()) {
        await expect(rows.nth(i)).toContainText(name);
        await expect(rows.nth(i)).toContainText(m(cents));
      }
      await expect(rows.nth(4)).toContainText(t('people.archived')); // an archived student with a balance stays on the list
      await unpaid.getByRole('button', { name: has(t('ui.more', { count: 6 })) }).click();
      await expect(rows).toHaveCount(6);
      await expect(rows.nth(5)).toContainText('Elif Demir');
      await expect(rows.nth(5)).toContainText(m(1000));
      await expect(unpaid.getByText('Mert Kaya')).toHaveCount(0);
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding));

      // December breakdown: billed per account with lessons · time, and what each paid in the month.
      const breakdown = section(app, 'money.breakdown.title').getByRole('link');
      const dec: [string, number, number, number, number][] = [
        // name, billed, lessons, minutes, received
        ['IELTS Akşam', 12000, 1, 90, 5000],
        ['Ece Şahin', 10000, 3, 140, 2000],
        ['Ali Çelik', 9000, 1, 90, 3000],
        ['Can Öz', 8500, 3, 120, 0], // the no-show is billed (40.00) but no time was taught
      ];
      for (const [i, [name, billed, lessons, minutes, received]] of dec.entries()) {
        await expect(breakdown.nth(i)).toContainText(name);
        await expect(breakdown.nth(i)).toContainText(m(billed));
        await expect(breakdown.nth(i)).toContainText(`${t('money.summary.lessons', { count: lessons })} · ${dur(minutes, lang)}`);
        if (received) await expect(breakdown.nth(i)).toContainText(t('money.breakdown.received', { amount: m(received) }));
        else await expect(breakdown.nth(i)).not.toContainText(t('money.breakdown.received', { amount: '' }).trim());
      }
      await section(app, 'money.breakdown.title').getByRole('button', { name: has(t('ui.more', { count: 6 })) }).click();
      await expect(breakdown).toHaveCount(6);
      const mert = breakdown.filter({ hasText: 'Mert Kaya' });
      await expect(mert).toContainText(m(2000));
      await expect(mert).toContainText(t('money.breakdown.received', { amount: m(5000) })); // overpaid: billed 20.00, paid 50.00

      // Payments received in December, then November (an archived payer is labelled).
      const payments = section(app, 'money.payments.title').getByRole('button');
      const pay = (name: string, cents: number, day: string, method: string) => payments.filter({ hasText: name }).filter({ hasText: m(cents) }).filter({ hasText: `${date(day, lang)} · ${t(`money.methods.${method}`)}` });
      await expect(payments).toHaveCount(5);
      await expect(pay('Ece Şahin', 2000, '2026-12-02', 'cash')).toHaveCount(1);
      await expect(pay('Mert Kaya', 5000, '2026-12-02', 'cash')).toHaveCount(1);
      await expect(pay('Ali Çelik', 3000, '2026-12-03', 'transfer')).toHaveCount(1);
      await expect(pay('IELTS Akşam', 5000, '2026-12-03', 'card')).toHaveCount(1);
      await expect(pay('Elif Demir', 1000, '2026-12-01', 'cash')).toHaveCount(1);
      await step(app, 'month', 'prev').click();
      await expect(payments).toHaveCount(2);
      await expect(pay('Ece Şahin', 4500, '2026-11-12', 'transfer')).toHaveCount(1);
      await expect(pay('Deniz Aydın', 2000, '2026-11-05', 'cash')).toHaveCount(1);
      await expect(payments.filter({ hasText: 'Deniz Aydın' })).toContainText(t('people.archived'));

      // A row opens its person, with the balance Earnings showed.
      await page.getByRole('link', { name: has('Ece Şahin') }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ece Şahin' })).toBeVisible();
      await expect(main(app).getByText(t('people.balance.owed', { amount: m(23000) }))).toBeVisible();
    });

    test('Students and groups: balances, attendance, lesson tallies and rates', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const person = (name: string) => page.getByRole('link', { name: has(name) }).first();
      const pct = (v: number) => t('people.percent', { value: v });
      await app.go('students');

      // List: only who owes carries a badge. Archived people are tucked behind a toggle; Mert is in credit.
      const owes = (c: number) => t('people.balance.owed', { amount: m(c) });
      for (const [name, c] of [['Ece Şahin', 23000], ['Ali Çelik', 9000], ['Can Öz', 11417], ['Elif Demir', 1000]] as const) await expect(person(name)).toContainText(owes(c));
      await expect(person('Mert Kaya')).not.toContainText(/Owes|Borçlu/);
      await expect(person('Deniz Aydın')).toHaveCount(0);
      await page.getByRole('button', { name: has(t('people.list.showArchived', { count: 1 })) }).click();
      await expect(person('Deniz Aydın')).toContainText(owes(4000));
      await expect(person('Deniz Aydın')).toContainText(t('people.archived'));
      await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
      await expect(person('IELTS Akşam')).toContainText(owes(7000)); // the group pays: it owes
      await expect(person('IELTS Akşam')).toContainText(t('people.list.members', { count: 2 }));
      await expect(person('9-A Matematik')).not.toContainText(/Owes|Borçlu/); // each student pays: the group owes nothing
      await expect(person('9-A Matematik')).toContainText(t('people.list.members', { count: 3 }));

      // Student pages. Attendance and lessons weigh a block by the lessons it holds; excused/cancelled never count against anyone.
      const open = async (name: string) => {
        await app.go('students');
        await pickRadio(page.getByRole('radio', { name: exact(t('people.list.students')) }));
        const archived = page.getByRole('button', { name: has(t('people.list.showArchived', { count: 1 })) }); // the toggle outlives navigation
        if (name === 'Deniz Aydın' && (await archived.isVisible())) await archived.click();
        await person(name).click();
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      };
      const expectStudent = async (name: string, v: { owed?: number; credit?: number; billed: number; paid: number; rate: number; lessons: number; homework?: number }) => {
        await open(name);
        const body = main(app).last();
        if (v.owed) await expect(body.getByText(owes(v.owed))).toBeVisible();
        if (v.credit) await expect(body.getByText(t('people.balance.credit', { amount: m(v.credit) }))).toBeVisible();
        await expect(body.getByText(t('people.balance.line', { billed: m(v.billed), paid: m(v.paid) }))).toBeVisible();
        const stats = [t('people.stats.attendance', { pct: pct(v.rate) }), v.homework === undefined ? '' : t('people.stats.homework', { pct: pct(v.homework) }), t('people.stats.lessons', { count: v.lessons })];
        await expect(body.getByText(stats.filter(Boolean).join(' · '))).toBeVisible();
      };
      // Ece: 7 lessons attended (the block of 2 counts twice), 1 missed in the group → 7 of 8.
      await expectStudent('Ece Şahin', { owed: 23000, billed: 29500, paid: 6500, rate: 88, lessons: 7, homework: 50 }); // homework: missed, done, partly
      await expect(main(app).last().getByText(t('people.lessons.absent'))).toBeVisible(); // the 9-A lesson she missed, in her timeline
      const ece = main(app).last();
      await expect(ece.getByText(t('people.syllabus.progress', { covered: 2, total: 4 }))).toBeVisible();
      await expect(ece.getByText(t('people.scores.trend.up'))).toBeVisible(); // 70% → 80% → 90%
      for (const [score, max, p] of [[14, 20, 70], [16, 20, 80], [9, 10, 90]] as const) await expect(ece.getByText(`${t('people.scores.of', { score, max })} · ${pct(p)}`)).toBeVisible();
      // Her next sessions: Monday's moved to Tuesday 17:30, then the Mondays.
      const next = ece.locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('calendar.section.title') }) }).getByRole('button');
      await expect(next.filter({ hasText: `${time('17:30', lang)} – ${time('18:30', lang)} · ${dur(60, lang)}` })).toHaveCount(1);
      await expect(next.filter({ hasText: `${time('16:00', lang)} – ${time('17:00', lang)} · ${dur(60, lang)}` })).toHaveCount(2); // then the next two Mondays
      await expect(next.filter({ hasText: / – / })).toHaveCount(3);
      // Mert: late counts as attended, he paid more than he was billed → credit.
      await expectStudent('Mert Kaya', { credit: 3000, billed: 2000, paid: 5000, rate: 100, lessons: 1 });
      // Can: 3 + 1 + 1 attended (the block, the January lesson, IELTS), the no-show is an absence → 5 of 6.
      await expectStudent('Can Öz', { owed: 11417, billed: 11417, paid: 0, rate: 83, lessons: 5 });
      await expectStudent('Ali Çelik', { owed: 9000, billed: 12000, paid: 3000, rate: 67, lessons: 2 }); // absent from IELTS, cancelled Thursday lesson ignored
      await expectStudent('Elif Demir', { owed: 1000, billed: 2000, paid: 1000, rate: 100, lessons: 1 });
      await expectStudent('Deniz Aydın', { owed: 4000, billed: 6000, paid: 2000, rate: 100, lessons: 2 });
      await expect(main(app).last().getByText(t('people.lifecycle.archivedNotice'))).toBeVisible();

      // Groups: the paying group has a balance and its own members' attendance; the per-student group has neither.
      const openGroup = async (name: string) => {
        await app.go('students');
        await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
        await person(name).click();
        await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
      };
      await openGroup('IELTS Akşam');
      const body = () => main(app).last();
      await expect(body().getByText(owes(7000))).toBeVisible();
      await expect(body().getByText(t('people.balance.line', { billed: m(12000), paid: m(5000) }))).toBeVisible();
      await expect(body().getByText(`${t('people.group.billingGroup')} · ${t('people.group.rate', { rate: m(8000) })}`)).toBeVisible();
      await expect(person('Can Öz').filter({ hasText: t('people.group.attendance', { attended: 1, total: 1, pct: pct(100) }) })).toBeVisible();
      await expect(person('Ali Çelik').filter({ hasText: t('people.group.attendance', { attended: 0, total: 1, pct: pct(0) }) })).toBeVisible();
      await openGroup('9-A Matematik');
      await expect(body().getByText(/Owes|Borçlu|Billed|Faturalanan/)).toHaveCount(0);
      await expect(body().getByText(`${t('people.group.billingEach')} · ${t('people.group.rate', { rate: m(2000) })}`)).toBeVisible();
      for (const [name, a, tot, p] of [['Elif Demir', 1, 1, 100], ['Mert Kaya', 1, 1, 100], ['Ece Şahin', 0, 1, 0]] as const) {
        await expect(person(name).filter({ hasText: t('people.group.attendance', { attended: a, total: tot, pct: pct(p) }) })).toBeVisible();
      }
    });

    test('Today: week chip, up next, today’s agenda and recent lessons', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      await app.go('today');
      // Same lessons, same prices as Earnings' week: 10 lessons taught, 485.00 earned.
      await expect(main(app).getByText(t('capture.today.week', { summary: `${t('capture.today.lessonCount', { count: FIGURES.week.lessons })} · ${m(FIGURES.week.earned)}` }))).toBeVisible();

      // Up next: Ali at 14:00 (four hours away); the 08:00 session is done, so it is not "next".
      const upNext = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('calendar.upNext.title') }) });
      await expect(upNext).toContainText('Ali Çelik');
      await expect(upNext).toContainText(`${time('14:00', lang)} – ${time('15:00', lang)}`);
      await expect(upNext).toContainText(t('calendar.countdown.in', { time: dur(240, lang) }));

      // Today's list: the 08:00 session completed by its block lesson, the evening group session, and the untimed lesson.
      const today = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('capture.today.scheduled') }) });
      const row = (name: string) => today.getByRole('button', { name: has(name) });
      await expect(today.getByRole('button')).toHaveCount(4); // + the "open calendar" action
      await expect(row('Can Öz')).toContainText(`${time('08:00', lang)} · ${dur(120, lang)}`);
      await expect(row('Can Öz')).toContainText('Mol');
      await expect(row('9-A Matematik')).toContainText(`${time('17:00', lang)} · ${dur(60, lang)}`);
      await expect(row('9-A Matematik')).toHaveAccessibleDescription(t('capture.today.logA11y', { name: '9-A Matematik' }));
      await expect(row('Ece Şahin')).toContainText(dur(60, lang));
      await expect(row('Ece Şahin')).toContainText('İntegral');
      await expect(row('Ali Çelik')).toHaveCount(0);

      // Recent: the last six days, newest first; durations are what was logged, the no-show and cancellation are labelled.
      const recent = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('capture.today.recent') }) });
      const lessons = recent.getByRole('button');
      await expect(lessons).toHaveCount(7);
      await expect(lessons.filter({ hasText: 'Can Öz' })).toContainText(t('capture.status.no_show'));
      await expect(lessons.filter({ hasText: 'Ali Çelik' }).filter({ hasText: t('capture.status.cancelled') })).toContainText(dur(60, lang));
      await expect(lessons.filter({ hasText: 'Ali Çelik' }).filter({ hasText: 'Kuvvet' })).toContainText(dur(90, lang));
      await expect(lessons.filter({ hasText: 'Ece Şahin' }).filter({ hasText: 'Türev' })).toContainText(dur(80, lang)); // the block: 2 lessons = 80 minutes
      await expect(lessons.filter({ hasText: 'IELTS Akşam' })).toContainText(dur(90, lang));
    });

    test('Calendar: sessions per day, states, moved, cancelled and ended series, archived history', async ({ app, t, lang, page }) => {
      await app.go('calendar');
      if (!app.isPhone) await pickRadio(page.getByRole('radio', { name: exact(t('calendar.view.agenda')) }));
      const relative = (iso: string) => {
        if (iso === '2026-12-04') return t('common.days.today');
        if (iso === '2026-12-03') return t('common.days.yesterday');
        if (iso === '2026-12-05') return t('common.days.tomorrow');
        const [y, mo, d] = iso.split('-').map(Number);
        return new Date(y, mo - 1, d).toLocaleDateString(TAGS[lang], { weekday: 'short', day: 'numeric', month: 'short' });
      };
      const count = (iso: string, n: number) => page.getByRole('button', { description: new RegExp(`^${esc(`${relative(iso)}, ${t('calendar.sessionCount', { count: n })}`)}$`) });
      const session = (name: string, from: string, to: string, state: string) =>
        main(app).getByRole('button', { name: new RegExp(`^${esc(name)}( |$)`), description: new RegExp(`^${esc(time(from, lang))} ?[–-] ?${esc(time(to, lang))}, ${esc(state)}(, .*)?$`) });
      const next = () => page.getByRole('button', { name: t('calendar.nextWeek') }).click();
      const prev = () => page.getByRole('button', { name: t('calendar.prevWeek') }).click();
      const S = (k: string) => t(`calendar.state.${k}`);

      // This week (30 Nov – 6 Dec). The cancelled Thursday lesson is not a session: Thursday has two.
      for (const [iso, n] of [['2026-11-30', 1], ['2026-12-01', 1], ['2026-12-02', 3], ['2026-12-03', 2], ['2026-12-04', 4], ['2026-12-05', 0], ['2026-12-06', 0]] as const) await expect(count(iso, n), iso).toBeVisible();
      await expect(session('Ece Şahin', '16:00', '17:00', S('done'))).toHaveCount(1); // Monday: the weekly series, completed by its lesson
      await expect(session('Ali Çelik', '17:00', '18:30', S('done'))).toHaveCount(1); // Tuesday: an ad hoc lesson, 90 minutes
      await expect(session('Elif Demir', '15:00', '16:00', S('checkin'))).toHaveCount(1); // Wednesday: the only session of a series that ended 2 Dec, never logged
      await expect(session('Ece Şahin', '16:00', '17:20', S('done'))).toHaveCount(1); // the 2-lesson block (80 minutes)
      await expect(session('9-A Matematik', '18:00', '19:00', S('done'))).toHaveCount(1);
      await expect(session('Can Öz', '15:00', '16:00', S('no_show'))).toHaveCount(1);
      await expect(session('Ali Çelik', '17:00', '18:00', S('cancelled'))).toHaveCount(1);
      await expect(session('IELTS Akşam', '18:30', '20:00', S('done'))).toHaveCount(1);
      await expect(session('Can Öz', '08:00', '10:00', S('done'))).toHaveCount(1); // Friday: the block lesson completes the 08:00 session
      await expect(session('Ali Çelik', '14:00', '15:00', S('upcoming'))).toHaveCount(1);
      await expect(session('9-A Matematik', '17:00', '18:00', S('upcoming'))).toHaveCount(1);
      await expect(main(app).getByRole('button', { name: new RegExp(`^Ece Şahin( |$)`), description: new RegExp(`^${esc(dur(60, lang))}, ${esc(S('done'))}`) })).toHaveCount(1); // the untimed lesson

      // Next week (7–13 Dec): Monday's session moved to Tuesday 17:30; Elif's series is over; Friday's Ali session is cancelled.
      await next();
      for (const [iso, n] of [['2026-12-07', 0], ['2026-12-08', 1], ['2026-12-09', 0], ['2026-12-11', 2]] as const) await expect(count(iso, n), iso).toBeVisible();
      await expect(session('Ece Şahin', '17:30', '18:30', S('upcoming'))).toHaveCount(1);
      await expect(session('Ece Şahin', '16:00', '17:00', S('upcoming'))).toHaveCount(0);
      await expect(session('Elif Demir', '15:00', '16:00', S('upcoming'))).toHaveCount(0);
      await expect(session('Ali Çelik', '14:00', '15:00', S('cancelled'))).toHaveCount(1);
      await expect(session('Can Öz', '08:00', '10:00', S('upcoming'))).toHaveCount(1);
      await expect(session('9-A Matematik', '17:00', '18:00', S('upcoming'))).toHaveCount(1);

      // The archived student's history stays: his November session is done, the 27 Oct one was cancelled, and nothing is planned from today.
      await prev();
      for (let i = 0; i < 4; i++) await prev(); // → week of 2 Nov
      await expect(session('Deniz Aydın', '17:00', '18:00', S('done'))).toHaveCount(1);
      await prev();
      await expect(session('Deniz Aydın', '17:00', '18:00', S('cancelled'))).toHaveCount(1);
      await expect(count('2026-10-27', 0)).toBeVisible(); // the cancelled session is no session: that Tuesday counts none
    });

    test('Exports: lessons and payments CSV and the statements add up to the screens', async ({ app, t, lang, page }) => {
      await page.addInitScript(() => {
        window.print = () => {
          window.top!.name = String(Number(window.top!.name || 0) + 1);
        };
      });
      await app.go('money');
      const m = (c: number) => money(c, cur(lang), lang);
      const download = async (what: 'lessons' | 'payments') => {
        await openExport(app);
        return (await exportFile(app, { what, format: 'csv', delimiter: 'comma' })).text;
      };
      const cents = (s: string) => Math.round(Number(s) * 100);

      // Lessons: every December lesson with its own amount; the column adds up to the Earned figure.
      const lessons = parseCsv(await download('lessons')).slice(1).map((r) => r.slice(0, 9));
      const done = t('money.status.done');
      expect(lessons).toEqual([
        ['2026-12-01', '17:00', 'Ali Çelik', 'Kuvvet', '90', '', '60.00', '90.00', done],
        ['2026-12-02', '16:00', 'Ece Şahin', 'Türev', '80', '2', '25.00', '50.00', done],
        ['2026-12-02', '18:00', '9-A Matematik', 'Üçgenler', '60', '', '20.00', '40.00', done], // Elif and Mert pay 20.00 each, Ece was absent
        ['2026-12-03', '15:00', 'Can Öz', '', '60', '', '40.00', '40.00', t('money.status.no_show')],
        ['2026-12-03', '17:00', 'Ali Çelik', '', '60', '', '60.00', '0.00', t('money.status.cancelled')],
        ['2026-12-03', '18:30', 'IELTS Akşam', 'Essay', '90', '', '80.00', '120.00', done],
        ['2026-12-04', '', 'Ece Şahin', 'İntegral', '60', '', '50.00', '50.00', done],
        ['2026-12-04', '08:00', 'Can Öz', 'Mol', '120', '3', '15.00', '45.00', done],
      ]);
      expect(lessons.reduce((s, r) => s + cents(r[7]), 0)).toBe(FIGURES.december.earned);

      // Payments: same five rows as the list, adding up to Received.
      const pays = parseCsv(await download('payments')).slice(1).map((r) => r.slice(0, 5)).sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`));
      expect(pays).toEqual([
        ['2026-12-01', 'Elif Demir', '10.00', t('money.methods.cash'), ''],
        ['2026-12-02', 'Ece Şahin', '20.00', t('money.methods.cash'), ''],
        ['2026-12-02', 'Mert Kaya', '50.00', t('money.methods.cash'), ''],
        ['2026-12-03', 'Ali Çelik', '30.00', t('money.methods.transfer'), ''],
        ['2026-12-03', 'IELTS Akşam', '50.00', t('money.methods.card'), ''],
      ]);
      expect(pays.reduce((s, r) => s + cents(r[2]), 0)).toBe(FIGURES.december.received);

      // Statements for December: brought-forward balance + the month's lessons − payments = what Earnings shows as owed.
      const statement = async (name: string) => {
        const button = main(app).getByRole('button', { name: exact(t('money.statement.action', { name })) });
        if (!(await button.isVisible())) await section(app, 'money.breakdown.title').getByRole('button', { name: has(t('ui.more', { count: 6 })) }).click();
        const before = Number(await page.evaluate(() => window.name || 0));
        await button.click();
        await expect.poll(() => page.evaluate(() => Number(window.name || 0))).toBe(before + 1);
        const html = (await page.locator('iframe').last().getAttribute('srcdoc')) ?? '';
        return html.replace(/<style[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/\s+/g, ' ').replace(/[\u00a0\u202f]/g, ' ');
      };
      const plain = (c: number) => m(c).replace(/[\u00a0\u202f]/g, ' ');
      const eom = date('2026-12-31', lang);
      const ece = await statement('Ece Şahin');
      expect(ece).toContain(`${t('money.statement.balanceBefore')} ${plain(15000)}`); // 30 Nov + 24 Nov + 10 Nov + 20 Dec 2025 = 195.00, less the 45.00 paid in November
      expect(ece).toContain(`${t('money.lesson.n', { count: 2 })}`); // the block
      expect(ece).toContain(`${t('money.statement.due', { date: eom })} ${plain(23000)}`);
      const ielts = await statement('IELTS Akşam');
      expect(ielts).toContain(`${t('money.statement.due', { date: eom })} ${plain(7000)}`);
      expect(ielts).not.toContain(t('money.statement.balanceBefore'));
      const mert = await statement('Mert Kaya');
      expect(mert).toContain('9-A Matematik · Üçgenler'); // his share of the group lesson, named after the group
      expect(mert).toContain(`${t('money.statement.balanceAt', { date: eom })} ${plain(-3000)}`); // in credit: "balance", not "due"
    });

    test('Reports: a student’s progress report counts a block of lessons as the lessons it holds', async ({ app, t, lang, page }) => {
      await app.go('students');
      await page.getByRole('link', { name: has('Ece Şahin') }).first().click();
      await page.getByRole('button', { name: exact(t('people.actions.report')) }).click();
      const pct = (v: number) => t('people.percent', { value: v });
      // December for Ece: the block (2) and today's lesson attended, the 9-A lesson missed → 3 of 4.
      await expect(app.sheet.getByText(t('people.report.attended', { count: 4, attended: 3, total: 4, pct: pct(75) }))).toBeVisible();
      await expect(app.sheet.getByText(`${date('2026-12-02', lang)}: Türev`)).toBeVisible();
      await expect(app.sheet.getByText(`${date('2026-12-04', lang)}: İntegral`)).toBeVisible();
      await expect(app.sheet.getByText('Üçgenler')).toHaveCount(0); // she was not there
      await expect(app.sheet.getByText(`${date('2026-11-30', lang)}: Limit`)).toHaveCount(0); // November
      await expect(app.sheet.getByText(t('people.report.syllabusLine', { covered: 2, total: 4, pct: pct(50) }))).toBeVisible();
      await expect(app.sheet.getByText(t('people.report.next', { title: 'İntegral' }))).toBeVisible();
      await expect(app.sheet.getByText(t('people.report.scoreLine', { title: 'Sınav', score: 9, max: 10, pct: pct(90), date: date('2026-12-02', lang) }))).toBeVisible();
      await expect(app.sheet.getByText(t('people.report.scoreLine', { title: 'Quiz 2', score: 16, max: 20, pct: pct(80), date: date('2026-11-24', lang) }))).toHaveCount(0); // November
      await page.getByRole('button', { name: exact(t('people.report.all')) }).click();
      await expect(app.sheet.getByText(t('people.report.attended', { count: 8, attended: 7, total: 8, pct: pct(88) }))).toBeVisible(); // everything: 7 of 8
      await expect(app.sheet.getByText(t('people.report.homework', { pct: pct(50) }))).toBeVisible();
      await expect(app.sheet.getByText(t('people.report.scoreLine', { title: 'Quiz 1', score: 14, max: 20, pct: pct(70), date: date('2026-11-10', lang) }))).toBeVisible();
    });

    test('Log sheet: the billing preview is what is charged, for hourly, per-student and whole-group billing', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const pick = async (name: string) => {
        await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
        await page.locator('dialog[open]').last().getByRole('combobox').fill(name);
        await page.locator('dialog[open]').last().getByRole('option', { name: has(name) }).first().click();
      };
      await openLog(app);
      await pick('9-A');
      // Each pays 20.00 for the hour: three students, all present.
      await expect(app.sheet.getByRole('button', { name: has(t('capture.log.summaryPerStudent', { count: 3, duration: dur(60, lang), rate: m(2000), total: m(6000) })) })).toBeVisible();
      const att = (name: string, status: string) => app.sheet.getByRole('button', { name: `${name}: ${t(`capture.attendance.${status}`)}` });
      await att('Ece Şahin', 'present').click(); // → late (still billed)
      await expect(app.sheet.getByRole('button', { name: has(t('capture.log.summaryPerStudent', { count: 3, duration: dur(60, lang), rate: m(2000), total: m(6000) })) })).toBeVisible();
      await att('Ece Şahin', 'late').click(); // → absent
      await att('Mert Kaya', 'present').click();
      await att('Mert Kaya', 'late').click();
      await att('Mert Kaya', 'absent').click(); // → excused
      await expect(att('Mert Kaya', 'excused')).toBeVisible();
      await expect(app.sheet.getByRole('button', { name: has(t('capture.log.summaryPerStudent', { count: 1, duration: dur(60, lang), rate: m(2000), total: m(2000) })) })).toBeVisible();
      await saveSheet(app);

      // Only Elif was charged: 20.00 more owed by him (1000 → 3000), Ece (230.00) and Mert (credit) unchanged; December earned +20.00, one more lesson.
      await app.go('money');
      const rows = section(app, 'money.owes.title').getByRole('link');
      await section(app, 'money.owes.title').getByRole('button', { name: has(t('ui.more', { count: 6 })) }).click(); // Elif (30.00) is the sixth
      await expect(rows.filter({ hasText: 'Elif Demir' })).toContainText(m(3000));
      await expect(rows.filter({ hasText: 'Ece Şahin' })).toContainText(m(23000));
      await expect(stat(app, 'money.summary.earned')).toContainText(m(FIGURES.december.earned + 2000));
      await expect(stat(app, 'money.summary.hours')).toContainText(t('money.summary.lessons', { count: FIGURES.december.lessons + 1 }));
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding + 2000));
    });

    test('Log sheet: editing an old group lesson never bills someone who joined the group later', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      // Can joins 9-A now.
      await app.go('students');
      await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
      await page.getByRole('link', { name: has('9-A Matematik') }).first().click();
      await page.getByRole('button', { name: exact(t('people.group.addStudent')) }).click();
      await app.dialogs.last().getByRole('option', { name: has('Can Öz') }).click();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('link', { name: has('Can Öz') }).first()).toBeVisible();

      // Open the 2 Dec lesson from Ece's timeline (she was absent): it lists the three who were there, not Can; saving it with a new topic bills the same three.
      await app.go('students');
      await pickRadio(page.getByRole('radio', { name: exact(t('people.list.students')) }));
      await page.getByRole('link', { name: has('Ece Şahin') }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ece Şahin' })).toBeVisible();
      await main(app).last().getByRole('button', { name: has('Üçgenler') }).click();
      await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleEdit') })).toBeVisible();
      await expect(app.sheet.getByRole('button', { name: new RegExp(`^(Elif Demir|Mert Kaya|Ece Şahin): `) })).toHaveCount(3);
      await expect(app.sheet.getByRole('button', { name: new RegExp(`^Can Öz: `) })).toHaveCount(0);
      await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill('Üçgenler 2');
      await saveSheet(app);

      await app.go('money');
      const owing = section(app, 'money.owes.title').getByRole('link');
      await expect(owing.filter({ hasText: 'Can Öz' })).toContainText(m(11417)); // unchanged
      await expect(stat(app, 'money.summary.earned')).toContainText(m(FIGURES.december.earned));
    });

    test('Switching a group to per-student billing leaves every past balance alone and bills only the lessons logged afterwards', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const owing = () => section(app, 'money.owes.title').getByRole('link');
      const expectOwed = async (rows: Record<string, number>, earned: number) => {
        await app.go('money');
        await section(app, 'money.owes.title').getByRole('button', { name: has(t('ui.more', { count: 6 })) }).click();
        for (const [name, cents] of Object.entries(rows)) await expect(owing().filter({ hasText: name })).toContainText(m(cents));
        await expect(stat(app, 'money.summary.earned')).toContainText(m(earned));
      };
      const openIelts = async () => {
        await app.go('students');
        await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
        await page.getByRole('link', { name: has('IELTS Akşam') }).first().click();
        await expect(page.getByRole('heading', { level: 1, name: 'IELTS Akşam' })).toBeVisible();
      };

      await openIelts();
      await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
      await app.sheet.getByRole('button', { name: exact(t('people.form.more')) }).click();
      await expect(app.sheet.getByText(t('people.form.billingChange'))).toHaveCount(0);
      await pickRadio(app.sheet.getByRole('radio', { name: exact(t('people.form.billingEach')) }));
      await expect(app.sheet.getByText(t('people.form.billingChange'))).toBeVisible(); // the notice appears with the choice
      await app.sheet.getByRole('button', { name: exact(t('common.actions.save')) }).click();
      await expect(page.locator('dialog[role="alertdialog"][open]').getByText(t('people.form.billingChange'))).toBeVisible();
      await confirmChange(app, t('people.form.billingChangeConfirm'));
      await expect(app.sheet).toHaveCount(0);
      // The group still owes for what it was billed as a whole; nobody else was re-priced.
      await expect(main(app).last().getByText(t('people.balance.line', { billed: m(12000), paid: m(5000) }))).toBeVisible();
      await expectOwed({ 'IELTS Akşam': 7000, 'Ali Çelik': 9000, 'Can Öz': 11417 }, FIGURES.december.earned);

      // Opening the old lesson still shows it billed to the group as a whole.
      await app.go('students');
      await pickRadio(page.getByRole('radio', { name: exact(t('people.list.students')) }));
      await page.getByRole('link', { name: has('Can Öz') }).first().click();
      await main(app).last().getByRole('button', { name: has('Essay') }).click();
      await expect(app.sheet.getByRole('button', { name: has(t('capture.log.summary', { duration: dur(90, lang), rate: m(8000), total: m(12000) })) })).toBeVisible();
      await closeSheet(app);

      // A lesson logged now is billed per student: Ali and Can pay 80.00 each, the group nothing more.
      await openLog(app);
      await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
      await page.locator('dialog[open]').last().getByRole('combobox').fill('IELTS');
      await page.locator('dialog[open]').last().getByRole('option', { name: has('IELTS Akşam') }).first().click();
      await expect(app.sheet.getByRole('button', { name: has(t('capture.log.summaryPerStudent', { count: 2, duration: dur(60, lang), rate: m(8000), total: m(16000) })) })).toBeVisible();
      await saveSheet(app);
      await expectOwed({ 'IELTS Akşam': 7000, 'Ali Çelik': 17000, 'Can Öz': 19417 }, FIGURES.december.earned + 16000);
    });

    test('Backup: a second device restoring the exported file reads exactly the same numbers', async ({ app, t, lang, page, newDevice }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const read = async (a: App) => ({
        earned: await stat(a, 'money.summary.earned').innerText(),
        received: await stat(a, 'money.summary.received').innerText(),
        outstanding: await stat(a, 'money.summary.outstanding').innerText(),
        owing: await section(a, 'money.owes.title').getByRole('link').allInnerTexts(),
      });
      await app.go('money');
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding));
      const original = await read(app);
      await app.go('settings');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: has(t('settings.backup.export')) }).click()]);
      const text = readFileSync(await download.path(), 'utf8');

      const { page: p2 } = await newDevice();
      const other = new App(p2, t, lang, app.isPhone);
      await other.seedEmpty();
      await other.go('settings');
      await p2.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(text) });
      await p2.getByRole('button', { name: exact(t('settings.backup.merge')) }).click();
      await expect(p2.getByRole('status').filter({ hasText: /\d+/ })).toBeVisible();
      await other.go('money');
      await expect(stat(other, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding));
      expect(await read(other)).toEqual(original);
      await expectPeriod(other, lang, FIGURES.december);
      // Calendar and Today agree on the second device too.
      await other.go('today');
      await expect(p2.getByText(t('capture.today.week', { summary: `${t('capture.today.lessonCount', { count: FIGURES.week.lessons })} · ${m(FIGURES.week.earned)}` }))).toBeVisible();
    });

    test('Calendar export: series, the moved session and the cancelled one reach the .ics file; archived and ended series do not', async ({ app, page }) => {
      await app.go('calendar');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: app.t('calendar.export') }).click()]);
      const ics = readFileSync(await download.path(), 'utf8').replace(/\r\n /g, '');
      expect(download.suggestedFilename()).toBe('lessonbook-schedule.ics');
      const events = ics.split('BEGIN:VEVENT').slice(1);
      const summaries = events.map((e) => /SUMMARY:(.*)/.exec(e)![1]).sort();
      // Four weekly series (Ece Mondays, Ali, Can and 9-A Fridays) and Ece's moved session; Deniz is archived and Elif's series is over.
      expect(summaries).toEqual(['9-A Matematik – Matematik', 'Ali Çelik – Fizik', 'Can Öz – Kimya', 'Ece Şahin – Matematik', 'Ece Şahin – Matematik']);
      const series = (who: string) => events.find((e) => e.includes(`SUMMARY:${who}`) && e.includes('RRULE'))!;
      expect(series('Ali Çelik')).toContain('DTSTART:20261204T140000');
      expect(series('Ali Çelik')).toContain('RRULE:FREQ=WEEKLY;BYDAY=FR');
      expect(series('Ali Çelik')).toContain('EXDATE:20261211T140000'); // the cancelled Friday
      expect(series('Ece Şahin')).toContain('EXDATE:20261207T160000'); // the Monday that moved…
      expect(events.find((e) => e.includes('SUMMARY:Ece') && !e.includes('RRULE'))).toContain('DTSTART:20261208T173000'); // …to Tuesday 17:30
      expect(ics).not.toContain('Deniz');
      expect(ics).not.toContain('Elif');
    });

    test('Rates: the log sheet prices with student → group → default, and archived students are not offered', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const summary = (rate: number, total = rate) => app.sheet.getByRole('button', { name: has(t('capture.log.summary', { duration: dur(60, lang), rate: m(rate), total: m(total) })) });
      const pickWho = async (name: string) => {
        const change = app.sheet.getByRole('button', { description: t('capture.owner.change') });
        if (await change.count()) await change.click(); // the chosen person collapses to one line; tapping it brings the chooser back
        await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
        await page.locator('dialog[open]').last().getByRole('combobox').fill(name);
        await page.locator('dialog[open]').last().getByRole('option', { name: has(name) }).first().click();
      };
      await openLog(app);
      await pickWho('Ece'); // her own rate
      await expect(summary(5000)).toBeVisible();
      await pickWho('Can'); // none: the default rate
      await expect(summary(4000)).toBeVisible();
      await pickWho('IELTS'); // a group that pays: the group's rate, 90 minutes not chosen: one hour
      await expect(summary(8000)).toBeVisible();
      await pickWho('Ali');
      await expect(summary(6000)).toBeVisible();
      await app.sheet.getByRole('button', { description: t('capture.owner.change') }).click();
      await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
      await page.locator('dialog[open]').last().getByRole('combobox').fill('Deniz');
      await expect(page.locator('dialog[open]').last().getByRole('option', { name: has('Deniz') })).toHaveCount(0); // archived: not offered
      await expect(page.locator('dialog[open]').last().getByRole('option')).toHaveCount(0);
    });

    test.describe('Sunday 23:59, the last minute of the week', () => {
      test.use({ now: '2026-12-06T23:59:00+03:00' });

      test('Earnings and Today still read the week that is ending', async ({ app, t, lang }) => {
        const m = (c: number) => money(c, cur(lang), lang);
        await app.go('today');
        await expect(main(app).getByText(t('capture.today.week', { summary: `${t('capture.today.lessonCount', { count: FIGURES.week.lessons })} · ${m(FIGURES.week.earned)}` }))).toBeVisible();
        await app.go('money');
        await period(app, 'week');
        await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-11-30', lang)} – ${date('2026-12-06', lang)}` })).toBeVisible();
        await expectPeriod(app, lang, FIGURES.week);
      });
    });

    test.describe('Monday 00:01, the first minute of a new week', () => {
      test.use({ now: '2026-12-07T00:01:00+03:00' });

      test('a new empty week on Earnings and Today, the month goes on, last week’s lessons are still "recent"', async ({ app, t, lang, page }) => {
        await app.go('today');
        await expect(main(app).getByText(/^(This week|Bu hafta)/)).toHaveCount(0); // nothing taught yet this week: no chip
        await expect(main(app).getByText(t('capture.today.nothing'))).toBeVisible(); // Monday's session moved to Tuesday
        const recent = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('capture.today.recent') }) });
        await expect(recent.getByRole('button')).toHaveCount(8); // the last six days: every December lesson
        await app.go('money');
        await expectPeriod(app, lang, FIGURES.december); // still December
        await period(app, 'week');
        await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-12-07', lang)} – ${date('2026-12-13', lang)}` })).toBeVisible();
        await expectPeriod(app, lang, { earned: 0, received: 0, minutes: 0, lessons: 0 });
        await step(app, 'week', 'prev').click();
        await expectPeriod(app, lang, FIGURES.week);
      });
    });

    test.describe('1 January 00:01, a new month and year', () => {
      test.use({ now: '2027-01-01T00:01:00+03:00' });

      test('Earnings: January and 2027 are empty, December and 2026 keep every figure, the week reaches back into December', async ({ app, t, lang }) => {
        await app.go('money');
        await expect(main(app).getByRole('heading', { level: 2, name: new Date(2027, 0, 1).toLocaleDateString(TAGS[lang], { month: 'long', year: 'numeric' }) })).toBeVisible();
        await expectPeriod(app, lang, { earned: 0, received: 0, minutes: 0, lessons: 0 });
        await step(app, 'month', 'prev').click();
        await expectPeriod(app, lang, FIGURES.december);
        await period(app, 'year');
        await expect(main(app).getByRole('heading', { level: 2, name: '2027' })).toBeVisible();
        await expectPeriod(app, lang, { earned: 0, received: 0, minutes: 0, lessons: 0 });
        await step(app, 'year', 'prev').click();
        await expectPeriod(app, lang, FIGURES.y2026);
        await expect(stat(app, 'money.summary.outstanding')).toContainText(money(FIGURES.outstanding, cur(lang), lang)); // owed does not care about the calendar
        await period(app, 'week');
        await expect(main(app).getByRole('heading', { level: 2, name: `${date('2026-12-28', lang)} – ${date('2027-01-03', lang)}` })).toBeVisible();
        await expect(main(app).getByText(t('money.chart.empty'))).toBeVisible();
      });
    });

    test.describe('Today at other times of the day', () => {
      test.describe('14:20, a session in progress', () => {
        test.use({ now: '2026-12-04T14:20:00+03:00' });
        test('Up next says "in progress" with the time left', async ({ app, t, lang, page }) => {
          await app.go('today');
          const card = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('calendar.upNext.now') }) });
          await expect(card).toContainText('Ali Çelik');
          await expect(card).toContainText(t('calendar.countdown.left', { time: dur(40, lang) }));
          await expect(card.getByRole('button', { name: exact(t('calendar.complete')) })).toBeVisible();
        });
      });

      test.describe('15:30, a session that ended unlogged', () => {
        test.use({ now: '2026-12-04T15:30:00+03:00' });
        test('Up next asks for the check-in and says how long ago it ended; the evening session is not next yet', async ({ app, t, lang, page }) => {
          await app.go('today');
          const card = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('calendar.upNext.checkin') }) });
          await expect(card).toContainText('Ali Çelik');
          await expect(card).toContainText(t('calendar.countdown.ended', { time: dur(30, lang) }));
          const list = main(app).locator('section').filter({ has: page.getByRole('heading', { level: 2, name: t('capture.today.scheduled') }) });
          await expect(list.getByRole('button', { name: has('9-A Matematik') })).toBeVisible(); // in the list, still upcoming
        });
      });
    });

    test('Earnings PIN: amounts are masked on every screen, the stored values never change, unlocking shows the same numbers', async ({ app, t, lang, page }) => {
      const m = (c: number) => money(c, cur(lang), lang);
      const MASK = '•••';
      const week = (amount: string) => t('capture.today.week', { summary: `${t('capture.today.lessonCount', { count: FIGURES.week.lessons })} · ${amount}` });
      await app.go('settings');
      await page.getByRole('switch', { name: t('privacy.toggle') }).click();
      await page.getByLabel(t('privacy.new'), { exact: true }).fill('4821');
      await page.getByLabel(t('privacy.again'), { exact: true }).fill('4821');
      await page.getByRole('button', { name: exact(t('privacy.setup.action')) }).click();
      await expect(page.getByRole('switch', { name: t('privacy.toggle') })).toBeChecked();
      await app.go('money');
      await page.getByRole('button', { name: exact(t('privacy.lockNow')) }).first().click();

      await app.go('today');
      await expect(main(app).getByText(week(MASK))).toBeVisible();
      await expect(main(app).getByText(m(FIGURES.week.earned))).toHaveCount(0);
      await app.go('students');
      await expect(page.getByRole('link', { name: has('Ece Şahin') }).first()).toContainText(t('people.balance.owed', { amount: MASK }));
      await page.getByRole('link', { name: has('Ece Şahin') }).first().click();
      await expect(page.getByRole('heading', { level: 1, name: 'Ece Şahin' })).toBeVisible();
      await expect(main(app).last().getByText(t('people.balance.owed', { amount: MASK }))).toBeVisible();
      await expect(main(app).last().getByText(t('people.balance.line', { billed: MASK, paid: MASK }))).toBeVisible();
      await app.go('money');
      await expect(page.getByText(t('privacy.locked.title'))).toBeVisible();

      // The backup of a locked device holds the real amounts: the mask is display only.
      await app.go('settings');
      const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: has(t('settings.backup.export')) }).click()]);
      const snap = JSON.parse(readFileSync(await download.path(), 'utf8')) as { tables: { payments: { id: string; amount_cents: number }[]; lessons: { id: string; rate_cents: number }[] } };
      expect(Object.fromEntries(snap.tables.payments.map((p) => [p.id, p.amount_cents]))).toEqual({ 'p-ece-dec': 2000, 'p-ece-nov': 4500, 'p-ali': 3000, 'p-ielts': 5000, 'p-deniz': 2000, 'p-elif': 1000, 'p-mert': 5000 });
      expect(snap.tables.lessons.find((l) => l.id === 'l-ece-block')!.rate_cents).toBe(2500);

      // Unlock: the very same figures as before.
      await app.go('money');
      await page.getByRole('button', { name: exact(t('privacy.locked.action')) }).click();
      await page.getByLabel(t('privacy.pin'), { exact: true }).fill('4821');
      await app.sheet.getByRole('button', { name: exact(t('privacy.unlock.action')) }).click();
      await expect(app.dialogs).toHaveCount(0);
      await expectPeriod(app, lang, FIGURES.december);
      await expect(stat(app, 'money.summary.outstanding')).toContainText(m(FIGURES.outstanding));
    });
  });
}
