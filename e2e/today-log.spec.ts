import { exact, has } from './app';
import { closeSheet, confirmDeletion, lessonRow, openLog, pickBilling, pickOwner, quickLog, saveSheet } from './flows';
import { expect, test } from './fixtures';
import { esc, money } from './format';
import { expectOn, focusSheet, pickRadio } from './ui';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

const celebration = (t: (k: string, v?: Record<string, string | number>) => string) =>
  new RegExp(`${t('ui.celebrate.lesson.title')}|${t('ui.celebrate.milestone.title', { count: 0 }).replace('0', '\\d+')}|${t('ui.celebrate.syllabus.title')}`);

test('logging is two taps after choosing who; Today shows it and a celebration appears', async ({ page, app, t }) => {
  await openLog(app);
  await expect(app.sheet.getByRole('button', { name: t('common.actions.save') })).toBeDisabled(); // nobody chosen yet
  await pickOwner(app, 'Oliver');
  // Defaults: today, 1 hour, done; the price preview is the real bill (35.00/h × 1h).
  await expectOn(app.sheet.getByRole('button', { name: exact(t('common.days.today')) }));
  await expectOn(app.sheet.getByRole('button', { name: '1h', exact: true }));
  await expect(app.sheet.getByRole('button', { name: has(`1h × ${money(3500, 'USD', 'en')}`) })).toBeVisible();
  await saveSheet(app);
  await expect(page.getByRole('status').filter({ hasText: celebration(t) })).toBeVisible();
  await expect(lessonRow(app, 'Oliver Smith').first()).toBeVisible();
});

test('previous homework is shown and can be marked; topic suggestions follow the syllabus', async ({ page, app, t }) => {
  await openLog(app);
  await pickOwner(app, 'Mia');
  // Last lesson's homework with its Done / Partly / Missed verdict.
  const last = app.sheet.getByText(/Practice problems: Linear equations/);
  await expect(last).toBeVisible();
  const partly = app.sheet.getByRole('button', { name: exact(t('capture.hw.partial')) });
  await partly.click();
  await expectOn(partly);
  await partly.click(); // tapping again clears it
  await expectOn(partly, false);
  await partly.click();

  // The next uncovered syllabus topic is offered first; typing filters suggestions.
  const topic = app.sheet.getByRole('textbox', { name: t('capture.log.topic') });
  await app.sheet.getByRole('button', { name: 'Graphs of lines' }).click();
  await expect(topic).toHaveValue('Graphs of lines');
  await topic.fill('lin');
  await expect(app.sheet.getByRole('button', { name: 'Linear equations' })).toBeVisible();
  await topic.fill('Graphs of lines');
  await saveSheet(app);
  // 5/6: the topic the cancelled lesson of 9 Nov skipped is still open, so the syllabus is not complete yet.
  await expect(page.getByRole('status').filter({ hasText: t('ui.celebrate.syllabus.title') })).toHaveCount(0);
  await openLog(app);
  await pickOwner(app, 'Mia');
  await app.sheet.getByRole('button', { name: 'Percentages' }).click(); // the next uncovered topic
  await saveSheet(app);
  // 6/6 topics: the syllabus is complete.
  await expect(page.getByRole('status').filter({ hasText: t('ui.celebrate.syllabus.title') })).toBeVisible();

  await app.go('students');
  await page.getByRole('link', { name: has('Mia Chen') }).first().click();
  await expect(page.getByRole('main').getByText('6/6')).toBeVisible();
  await expect(page.getByRole('button', { name: has('Graphs of lines') }).first()).toBeVisible();
  // The homework verdict was saved on the earlier lesson.
  await expect(page.getByText(t('people.lessons.hwPartial')).first()).toBeVisible();
});

test('date and time are native inputs; yesterday and custom dates work', async ({ page, app, t }) => {
  await openLog(app);
  await pickOwner(app, 'Zeynep');
  await app.sheet.getByRole('button', { name: exact(t('common.days.yesterday')) }).click();
  await expectOn(app.sheet.getByRole('button', { name: exact(t('common.days.yesterday')) }));

  await app.sheet.getByRole('button', { name: exact(t('capture.log.date')) }).click();
  const date = app.sheet.getByLabel(t('capture.log.date'), { exact: true }).last();
  await expect(date).toHaveAttribute('type', 'date');
  await date.fill('2026-11-20');
  await app.sheet.getByRole('button', { name: exact(t('capture.log.time')) }).click();
  const time = app.sheet.getByRole('textbox', { name: t('capture.log.time') }).or(app.sheet.getByLabel(t('capture.log.time'), { exact: true }));
  await expect(time.first()).toHaveAttribute('type', 'time');
  await expect(time.first()).toHaveValue('10:00'); // the frozen clock
  await time.first().fill('14:30');
  await saveSheet(app);

  // Reopen from the student's history: the saved date and time round-trip.
  await app.go('students');
  await page.getByRole('link', { name: has('Zeynep Kaya') }).first().click();
  await page.getByRole('button', { name: has('Nov 20') }).first().click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleEdit') })).toBeVisible();
  await expect(app.sheet.getByLabel(t('capture.log.date'), { exact: true }).last()).toHaveValue('2026-11-20');
  await expect(app.sheet.getByLabel(t('capture.log.time'), { exact: true }).first()).toHaveValue('14:30');
});

test('hourly mode: duration chips, custom minutes, price preview, notes and homework', async ({ page, app, t, lang }) => {
  await openLog(app);
  await pickOwner(app, 'Oliver');
  const chip45 = app.sheet.getByRole('button', { name: '45m', exact: true });
  await chip45.click();
  await expectOn(chip45);
  await expect(app.sheet.getByRole('button', { name: has(`${money(2625, 'USD', lang)}`) }).first()).toBeVisible(); // 35.00 × 45/60
  await app.sheet.getByRole('button', { name: exact(t('capture.log.durationOther')) }).click();
  const minutes = app.sheet.getByLabel(t('capture.log.minutes'), { exact: true });
  await minutes.fill('50');
  await expect(app.sheet.getByRole('button', { name: has(money(2917, 'USD', lang)) }).first()).toBeVisible(); // 35.00 × 50/60 = 29.1667 → 29.17
  await minutes.fill('0');
  await expect(app.sheet.getByRole('button', { name: t('common.actions.save') })).toBeDisabled(); // a zero-length lesson is not a lesson
  await minutes.fill('50');

  await app.sheet.getByRole('button', { name: exact(t('capture.log.notes')) }).click();
  await app.sheet.getByRole('textbox', { name: t('capture.log.notes') }).fill('Great focus today');
  // Tapping the chip of a field that holds text must not hide (or lose) it; an empty one folds away again.
  await app.sheet.getByRole('button', { name: exact(t('capture.log.notes')) }).click();
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.notes') })).toHaveValue('Great focus today');
  await app.sheet.getByRole('button', { name: exact(t('capture.log.homework')) }).click();
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.homework') })).toBeVisible();
  await app.sheet.getByRole('button', { name: exact(t('capture.log.homework')) }).click();
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.homework') })).toHaveCount(0);
  await app.sheet.getByRole('button', { name: exact(t('capture.log.homework')) }).click();
  await app.sheet.getByRole('textbox', { name: t('capture.log.homework') }).fill('Exercises 4-6');
  await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill('Stoichiometry');
  await saveSheet(app);

  await lessonRow(app, 'Oliver Smith').first().click();
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.notes') })).toHaveValue('Great focus today');
  await expect(app.sheet.getByRole('textbox', { name: t('capture.log.homework') })).toHaveValue('Exercises 4-6');
  await expect(app.sheet.getByLabel(t('capture.log.minutes'), { exact: true })).toHaveValue('50');
  await closeSheet(app);
});

test('billing by lesson: count chips replace minutes and the price follows the count', async ({ page, app, t, lang }) => {
  await app.go('settings');
  await pickBilling(app, page.getByRole('radio', { name: exact(t('money.billing.lesson')) }));
  await page.getByLabel(t('money.billing.length'), { exact: true }).fill('45');
  await page.getByLabel(t('money.billing.length'), { exact: true }).blur();

  await openLog(app);
  await pickOwner(app, 'Oliver');
  await expect(app.sheet.getByRole('button', { name: '45m' })).toHaveCount(0);
  await expectOn(app.sheet.getByRole('button', { name: '1', exact: true }));
  await app.sheet.getByRole('button', { name: '2', exact: true }).click();
  // Student rate is per lesson now: 2 lessons × 35.00 = 70.00.
  await expect(app.sheet.getByRole('button', { name: has(money(7000, 'USD', lang)) }).first()).toBeVisible();
  await app.sheet.getByRole('button', { name: exact(t('money.lesson.other')) }).click();
  await app.sheet.getByLabel(t('money.lesson.count'), { exact: true }).fill('4');
  await expect(app.sheet.getByRole('button', { name: has(money(14000, 'USD', lang)) }).first()).toBeVisible();
  await saveSheet(app);
  await app.go('today');
  await expect(lessonRow(app, 'Oliver Smith').first()).toBeVisible();
});

test('group lesson: attendance cycles and per-student billing counts attendees', async ({ page, app, t, lang }) => {
  // Mia's attendance rate before: an absence at the lesson logged below must lower it.
  const rate = async () => {
    await app.go('students');
    await page.getByRole('link', { name: has('Mia Chen') }).first().click();
    const pill = page.getByText(new RegExp(esc(t('people.stats.attendance', { pct: '@@' })).replace('@@', '(\\d+)%'))).first();
    await expect(pill).toBeVisible();
    return Number((await pill.innerText()).match(/(\d+)%/)![1]);
  };
  const before = await rate();
  await openLog(app);
  await pickOwner(app, 'Year 10');
  // Year 10 Maths: each pays $20/h; three members, all present by default → 1h × 20 × 3.
  await expect(app.sheet.getByText(t('capture.log.attendance'))).toBeVisible();
  const summary = (total: number, n: number) => app.sheet.getByRole('button', { name: has(money(total, 'USD', lang)) }).and(app.sheet.getByRole('button', { name: has(`${n}`) }));
  await expect(summary(6000, 3).first()).toBeVisible();
  const mia = app.sheet.getByRole('button', { name: new RegExp(`Mia Chen: ${t('capture.attendance.present')}`) });
  await mia.click();
  await expect(app.sheet.getByRole('button', { name: new RegExp(`Mia Chen: ${t('capture.attendance.late')}`) })).toBeVisible(); // present → late (still attends)
  await app.sheet.getByRole('button', { name: new RegExp(`Mia Chen: ${t('capture.attendance.late')}`) }).click();
  await expect(app.sheet.getByRole('button', { name: new RegExp(`Mia Chen: ${t('capture.attendance.absent')}`) })).toBeVisible(); // → absent (not billed)
  await expect(summary(4000, 2).first()).toBeVisible();
  await saveSheet(app);

  // The absence is recorded: Mia's attendance rate dropped.
  expect(await rate()).toBeLessThan(before);
});

test('no-show and cancelled change billing; non-billable is not charged', async ({ page, app, t, lang }) => {
  await openLog(app);
  await pickOwner(app, 'Oliver');
  await pickRadio(app.sheet.getByRole('radio', { name: exact(t('capture.status.cancelled')) }));
  await expect(app.sheet.getByText(t('capture.log.notCharged'))).toBeVisible();
  await pickRadio(app.sheet.getByRole('radio', { name: exact(t('capture.status.no_show')) }));
  // A no-show is charged like a lesson unless it is marked not billable.
  const summary = app.sheet.getByRole('button', { name: has(money(3500, 'USD', lang)) }).first();
  await expect(summary).toBeVisible();
  await summary.click(); // expands the rate and Billable controls
  const billable = app.sheet.getByRole('switch', { name: t('capture.log.billable') });
  await billable.click();
  await expect(app.sheet.getByText(t('capture.log.notBilled'))).toBeVisible();
  await saveSheet(app);

  await app.go('students');
  await page.getByRole('link', { name: has('Oliver Smith') }).first().click();
  await expect(page.getByRole('button', { name: has(t('people.lessons.noShow')) }).first()).toBeVisible();
  // Not billed: the balance is unchanged from the sample ($295.00 owed).
  await expect(page.getByText(t('people.balance.owed', { amount: money(29500, 'USD', lang) })).first()).toBeVisible();
});

test('edit and delete a lesson', async ({ page, app, t }) => {
  await quickLog(app, 'Oliver');
  await lessonRow(app, 'Oliver Smith').first().click();
  await expect(app.sheet.getByRole('heading', { name: t('capture.log.titleEdit') })).toBeVisible();
  await app.sheet.getByRole('textbox', { name: t('capture.log.topic') }).fill('Edited topic');
  await saveSheet(app);
  await expect(page.getByText('Edited topic').first()).toBeVisible();

  await lessonRow(app, 'Oliver Smith').first().click();
  await confirmDeletion(app, app.sheet.getByRole('button', { name: t('capture.log.delete') }), t('common.actions.delete'));
  await expect(app.sheet).toHaveCount(0);
  await expect(page.getByText('Edited topic')).toHaveCount(0);
});

test('Ctrl/⌘+Enter saves and Esc discards', async ({ page, app, t }) => {
  await openLog(app);
  await pickOwner(app, 'Oliver');
  await closeSheet(app); // Esc: nothing logged
  await expect(lessonRow(app, 'Oliver Smith').filter({ hasText: t('common.days.today') })).toHaveCount(0);

  await openLog(app);
  await pickOwner(app, 'Oliver');
  await focusSheet(app.sheet);
  await page.keyboard.press('ControlOrMeta+Enter');
  await expect(app.sheet).toHaveCount(0);
  await expect(lessonRow(app, 'Oliver Smith').first()).toBeVisible();
});
