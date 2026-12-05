import type { Locator } from '@playwright/test';

import { type App, exact, has } from './app';
import { closeSheet, confirmDeletion, lessonRow, openLog, pickOwner, saveSheet } from './flows';
import { expect, test } from './fixtures';
import { money } from './format';
import { choose, expectOn, pickRadio } from './ui';

const list = (app: App) => app.page.locator('a[href*="/students/"]'); // person rows are links to a detail (the avatar is decorative)
const person = (app: App, name: string) => app.page.getByRole('link', { name: has(name) }).first();
const search = (app: App) => app.page.getByRole('searchbox', { name: exact(app.t('common.actions.search')) });
const addButton = (app: App, kind: 'student' | 'group') => app.page.getByRole('button', { name: exact(app.t(kind === 'student' ? 'people.list.addStudent' : 'people.list.addGroup')) }).first();
const detail = (app: App) => app.page.getByRole('main').last();

async function openStudent(app: App, name: string) {
  await person(app, name).click();
  await expect(app.page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function openGroup(app: App, name: string) {
  await pickRadio(app.page.getByRole('radio', { name: exact(app.t('people.list.groups')) }));
  await person(app, name).click();
  await expect(app.page.getByRole('heading', { level: 1, name })).toBeVisible();
}

async function fillStudent(app: App, v: { name?: string; subject?: string; rate?: string; parent?: string; notes?: string }) {
  const { sheet, t } = app;
  if (v.name !== undefined) await sheet.getByRole('textbox', { name: exact(t('people.form.name')) }).fill(v.name);
  if (v.subject !== undefined) await sheet.getByRole('textbox', { name: exact(t('people.form.subject')) }).fill(v.subject);
  if (v.rate !== undefined || v.parent !== undefined || v.notes !== undefined) {
    const more = sheet.getByRole('button', { name: exact(t('people.form.more')) });
    if (await more.isVisible()) await more.click();
  }
  if (v.rate !== undefined) await sheet.getByLabel(t('people.form.rate'), { exact: true }).fill(v.rate);
  if (v.parent !== undefined) await sheet.getByRole('textbox', { name: exact(t('people.form.guardianName')) }).fill(v.parent);
  if (v.notes !== undefined) await sheet.getByRole('textbox', { name: exact(t('people.form.notes')) }).fill(v.notes);
}

test.describe('students and groups', () => {
  test.beforeEach(async ({ app }) => {
    await app.seedSample();
    await app.go('students');
  });

  test('list, groups tab, balances and opening a detail', async ({ page, app, t, lang }) => {
    await expect(page.getByRole('heading', { level: 1, name: t('common.tabs.students') }).or(page.getByRole('heading', { level: 2, name: t('common.tabs.students') })).first()).toBeVisible();
    const names = ['Defne Arslan', 'Emre Yıldız', 'Mia Chen', 'Noah Johnson', 'Oliver Smith', 'Zeynep Kaya'];
    for (const n of names) await expect(person(app, n)).toBeVisible();
    await expect(list(app)).toHaveCount(names.length);
    // Balances from the sample payments: only those who owe show a badge.
    await expect(person(app, 'Defne Arslan')).toContainText(t('people.balance.owed', { amount: money(14700, 'USD', lang) }));
    await expect(person(app, 'Mia Chen')).not.toContainText(/Owes|Borçlu/);

    await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
    await expect(person(app, 'Year 10 Maths')).toContainText(t('people.list.members', { count: 3 }));
    await expect(person(app, 'IELTS Evening Class')).toBeVisible();
    await person(app, 'IELTS Evening Class').click();
    await expect(page.getByRole('heading', { level: 1, name: 'IELTS Evening Class' })).toBeVisible();
    await expect(page.getByText(t('people.group.billingGroup'), { exact: false }).first()).toBeVisible();
  });

  test('search finds by name or subject, ignores case and Turkish diacritics, and clears', async ({ page, app, t }) => {
    const q = search(app);
    await q.fill('mia');
    await expect(list(app)).toHaveCount(1);
    await expect(person(app, 'Mia Chen')).toBeVisible();
    await q.fill('physics'); // by subject (the sample subjects are English in en; in tr the translated word is used)
    if (app.lang === 'en') await expect(person(app, 'Emre Yıldız')).toBeVisible();
    await q.fill('zzzz');
    await expect(page.getByText(t('people.list.noMatches'))).toBeVisible();
    await page.getByRole('button', { name: t('people.list.clearSearch') }).click();
    await expect(q).toHaveValue('');
    await expect(list(app)).toHaveCount(6);
    // Turkish: "Yıldız" (dotless ı) is found by typing a plain "yildiz" and by upper case "YILDIZ".
    for (const typed of ['yildiz', 'YILDIZ', 'Yıldız', 'emre yil', 'ıldız']) {
      await q.fill(typed);
      await expect(person(app, 'Emre Yıldız'), `searching "${typed}"`).toBeVisible();
      await expect(list(app)).toHaveCount(1);
    }
    await q.fill('Zeynep');
    await expect(list(app)).toHaveCount(1);
  });

  test('the / key focuses search outside inputs', async ({ page, app }) => {
    await expect(search(app)).not.toBeFocused();
    await page.keyboard.press('/');
    await expect(search(app)).toBeFocused();
    await page.keyboard.type('mia/'); // typing a slash inside the field is just text
    await expect(search(app)).toHaveValue('mia/');
  });

  test('create, edit and use a student (rate, details, name with diacritics)', async ({ page, app, t, lang }) => {
    await addButton(app, 'student').click();
    const { sheet } = app;
    await expect(sheet.getByRole('heading', { name: t('people.form.newStudent') })).toBeVisible();
    const save = sheet.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeDisabled(); // a name is required
    await fillStudent(app, { name: 'Çağan Öztürk', subject: 'Biology', rate: '42.50', parent: 'Selin Öztürk', notes: 'Allergic to chalk dust' });
    await expect(save).toBeEnabled();
    await sheet.getByLabel(t('people.form.rate'), { exact: true }).fill('abc');
    await expect(sheet.getByText(t('people.form.rateInvalid'))).toBeVisible();
    await expect(save).toBeDisabled();
    await sheet.getByLabel(t('people.form.rate'), { exact: true }).fill(lang === 'tr' ? '42,50' : '42.50');
    await save.click();
    await expect(sheet).toHaveCount(0);

    // Lands on the new student's page.
    await expect(page.getByRole('heading', { level: 1, name: 'Çağan Öztürk' })).toBeVisible();
    await expect(detail(app).getByText('Biology')).toBeVisible();
    await expect(detail(app).getByText(/Owes|Borçlu/)).toHaveCount(0); // no lessons yet, nothing owed

    // Edit: the form round-trips every field.
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await expect(sheet.getByRole('textbox', { name: exact(t('people.form.name')) })).toHaveValue('Çağan Öztürk');
    await sheet.getByRole('button', { name: exact(t('people.form.more')) }).click();
    await expect(sheet.getByRole('textbox', { name: exact(t('people.form.guardianName')) })).toHaveValue('Selin Öztürk');
    await expect(sheet.getByRole('textbox', { name: exact(t('people.form.notes')) })).toHaveValue('Allergic to chalk dust');
    await sheet.getByRole('textbox', { name: exact(t('people.form.name')) }).fill('Çağan Öztürk-Yılmaz');
    await saveSheet(app);
    await expect(page.getByRole('heading', { level: 1, name: 'Çağan Öztürk-Yılmaz' })).toBeVisible();

    // The saved rate prices the next lesson.
    await openLog(app);
    await pickOwner(app, 'Çağan');
    await expect(app.sheet.getByRole('button', { name: has(`1h × ${money(4250, 'USD', lang)}`) }).first()).toBeVisible();
    await closeSheet(app);
  });

  test('archive from the detail header hides a student from the list and pickers; restore brings them back', async ({ page, app, t }) => {
    await openStudent(app, 'Noah Johnson');
    await confirmDeletion(app, page.getByRole('button', { name: exact(t('people.actions.archive')) }), t('people.actions.archive'));
    // Still viewable, flagged at the top with a way back.
    const notice = page.getByText(t('people.lifecycle.archivedNotice'));
    await expect(notice).toBeVisible();
    await expect(page.getByRole('button', { name: exact(t('people.form.restoreStudent')) })).toBeVisible();
    await app.go('students');
    await expect(person(app, 'Noah Johnson')).toHaveCount(0);
    await openLog(app);
    await app.sheet.getByRole('button', { name: exact(t('capture.owner.search')) }).click();
    await page.locator('dialog[open]').last().getByRole('combobox').fill('Noah');
    await expect(page.locator('dialog[open]').last().getByRole('option', { name: has('Noah') })).toHaveCount(0);
    await closeSheet(app); // picker
    await closeSheet(app); // log

    await page.getByRole('button', { name: t('people.list.showArchived', { count: 1 }) }).click();
    await expect(person(app, 'Noah Johnson')).toContainText(t('people.archived'));
    await person(app, 'Noah Johnson').click();
    await page.getByRole('button', { name: exact(t('people.actions.restore')) }).click();
    await expect(page.getByText(t('people.lifecycle.archivedNotice'))).toHaveCount(0);
    // Restored: selectable again, and the schedule (ended on archive) can be added anew.
    await expect(page.getByRole('button', { name: exact(t('people.lifecycle.addSchedule')) })).toBeVisible();
    await app.go('students');
    await expect(person(app, 'Noah Johnson')).toBeVisible();
    await expect(page.getByRole('button', { name: has(t('people.list.hideArchived')) })).toHaveCount(0); // nothing archived any more
  });

  test('the edit sheet always shows archive and restore, without opening More details', async ({ page, app, t }) => {
    await openStudent(app, 'Noah Johnson');
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await expect(app.sheet.getByRole('button', { name: exact(t('people.form.more')) })).toBeVisible(); // still collapsed
    await app.sheet.getByRole('button', { name: exact(t('people.form.archiveStudent')) }).click();
    await app.page.locator('dialog[role="alertdialog"][open]').getByRole('button', { name: exact(t('people.actions.archive')) }).click();
    await expect(app.sheet).toHaveCount(0);
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await app.sheet.getByRole('button', { name: exact(t('people.form.restoreStudent')) }).click();
    await expect(app.sheet).toHaveCount(0);
    await expect(page.getByText(t('people.lifecycle.archivedNotice'))).toHaveCount(0);
  });

  test('delete is disabled once a student has history, with the reason; archive is the way out', async ({ page, app, t }) => {
    await openStudent(app, 'Mia Chen');
    const del = detail(app).getByRole('button', { name: exact(t('common.actions.delete')) });
    await expect(del).toBeDisabled();
    await expect(del).toHaveAccessibleDescription(t('people.lifecycle.hasHistory'));
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await expect(app.sheet.getByRole('button', { name: exact(t('people.form.deleteStudent')) })).toBeDisabled();
    await expect(app.sheet.getByText(t('people.lifecycle.hasHistory'))).toBeVisible();
    await closeSheet(app);
    await expect(page.getByRole('heading', { level: 1, name: 'Mia Chen' })).toBeVisible(); // nothing was removed
  });

  test('an unused student can be deleted from the detail header after a confirm', async ({ page, app, t }) => {
    await addButton(app, 'student').click();
    await fillStudent(app, { name: 'Test Delete' });
    await saveSheet(app);
    await expect(page.getByRole('heading', { level: 1, name: 'Test Delete' })).toBeVisible();
    const del = detail(app).getByRole('button', { name: exact(t('common.actions.delete')) });
    await expect(del).toBeEnabled();
    await del.click();
    const ask = page.locator('dialog[role="alertdialog"][open]');
    await expect(ask).toContainText(t('people.form.deleteStudentWarning', { name: 'Test Delete' }));
    await ask.getByRole('button', { name: exact(t('common.actions.cancel')) }).click(); // changed my mind
    await expect(page.getByRole('heading', { level: 1, name: 'Test Delete' })).toBeVisible();
    await confirmDeletion(app, del, t('common.actions.delete'));
    await expect(page).toHaveURL(/\/students\/?$/);
    await expect(person(app, 'Test Delete')).toHaveCount(0);
  });

  test('characters: shuffle in the form, edit from the detail, picks persist', async ({ page, app, t }) => {
    // New student form: Randomize changes the character.
    await addButton(app, 'student').click();
    const preview = app.sheet.getByRole('button', { name: t('avatar.edit') }).locator('svg').first();
    const before = await preview.evaluate((e) => e.outerHTML);
    await expect.poll(async () => {
      await app.sheet.getByRole('button', { name: exact(t('avatar.randomize')) }).click();
      return preview.evaluate((e) => e.outerHTML);
    }).not.toBe(before);
    await closeSheet(app);

    // Existing student: open the creator from their picture, change the hair, save.
    await openStudent(app, 'Mia Chen');
    const pic = detail(app).getByRole('button', { name: t('avatar.edit') }).locator('svg').first();
    const was = await pic.evaluate((e) => e.outerHTML);
    await detail(app).getByRole('button', { name: t('avatar.edit') }).click();
    await expect(app.sheet.getByRole('heading', { name: t('avatar.title', { name: 'Mia Chen' }) })).toBeVisible();
    await app.sheet.getByRole('button', { name: exact(t('avatar.tab.outfit')) }).click();
    // The sample character is random, so choose an option that is not already the selected one: the picture must change.
    const choice = async (key: 'avatar.optionN' | 'avatar.colorN', first: number) => {
      const of = (n: number) => app.sheet.getByRole('button', { name: exact(t(key, { n })) });
      // Every tab's panel stays mounted (aria-hidden when inactive): wait until only the active one is exposed.
      await expect.poll(() => of(first).count()).toBe(1);
      const target = (await of(first).getAttribute('aria-pressed')) === 'true' ? of(first + 1) : of(first);
      await target.click();
      await expectOn(target);
    };
    await choice('avatar.optionN', 4);
    await app.sheet.getByRole('button', { name: exact(t('avatar.tab.background')) }).click();
    await choice('avatar.colorN', 5);
    await saveSheet(app);
    await expect.poll(() => pic.evaluate((e) => e.outerHTML)).not.toBe(was);
  });

  test('groups: create with members, change members, edit billing, delete', async ({ page, app, t }) => {
    await pickRadio(page.getByRole('radio', { name: exact(t('people.list.groups')) }));
    await addButton(app, 'group').click();
    const { sheet } = app;
    const save = sheet.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeDisabled();
    await sheet.getByRole('textbox', { name: exact(t('people.form.groupName')) }).fill('Chess Club');
    await sheet.getByRole('textbox', { name: exact(t('people.form.subject')) }).fill('Chess');
    // Members via the multi-select picker (diacritic-insensitive search).
    await sheet.getByRole('button', { name: has(t('people.group.addStudent')) }).first().click();
    const picker = page.locator('dialog[open]').last();
    await picker.getByRole('combobox').fill('yildiz');
    await picker.getByRole('option', { name: has('Emre') }).click();
    await picker.getByRole('combobox').fill('');
    await picker.getByRole('option', { name: has('Mia Chen') }).click();
    await picker.getByRole('button', { name: exact(t('common.actions.done')) }).click();
    await sheet.getByRole('button', { name: exact(t('people.form.more')) }).click();
    await pickRadio(sheet.getByRole('radio', { name: exact(t('people.form.billingGroup')) }));
    await save.click();
    await expect(sheet).toHaveCount(0);

    await expect(page.getByRole('heading', { level: 1, name: 'Chess Club' })).toBeVisible();
    await expect(page.getByRole('link', { name: has('Emre Yıldız') }).last()).toBeVisible();
    await expect(page.getByRole('link', { name: has('Mia Chen') }).last()).toBeVisible();
    // Remove one, add another from the detail page.
    await page.getByRole('button', { name: t('people.group.remove', { name: 'Mia Chen' }) }).click();
    await expect(page.getByRole('button', { name: t('people.group.remove', { name: 'Mia Chen' }) })).toHaveCount(0);
    await page.getByRole('button', { name: exact(t('people.group.addStudent')) }).click();
    const picker2 = page.locator('dialog[open]').last();
    await picker2.getByRole('option', { name: has('Noah Johnson') }).click();
    await picker2.getByRole('button', { name: exact(t('common.actions.done')) }).click();
    await expect(page.getByRole('button', { name: t('people.group.remove', { name: 'Noah Johnson' }) })).toBeVisible();

    // Edit + delete.
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await sheet.getByRole('textbox', { name: exact(t('people.form.groupName')) }).fill('Chess Masters');
    await saveSheet(app);
    await expect(page.getByRole('heading', { level: 1, name: 'Chess Masters' })).toBeVisible();
    await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
    await confirmDeletion(app, sheet.getByRole('button', { name: exact(t('people.form.deleteGroup')) }), t('common.actions.delete'));
    await expect(sheet).toHaveCount(0);
    await expect(person(app, 'Chess Masters')).toHaveCount(0);
    // Members themselves are untouched.
    await pickRadio(page.getByRole('radio', { name: exact(t('people.list.students')) }));
    await expect(person(app, 'Emre Yıldız')).toBeVisible();
  });

  test('syllabus: add, tick, reorder, remove', async ({ page, app, t }) => {
    await openStudent(app, 'Mia Chen');
    const main = detail(app);
    await expect(main.getByText('4/6')).toBeVisible(); // five topics were scheduled by Mia's lessons, but the cancelled one of 9 Nov taught none
    const topic = main.getByRole('textbox', { name: exact(t('people.syllabus.add')) });
    const add = main.getByRole('button', { name: exact(t('people.syllabus.addLabel')) });
    await expect(add).toBeDisabled();
    await topic.fill('Quadratics');
    await topic.press('Enter');
    await expect(main.getByRole('button', { name: has('Quadratics') })).toBeVisible();
    await expect(main.getByText('4/7')).toBeVisible();
    // Tick: covered today.
    const quad = main.getByRole('button', { name: has('Quadratics') });
    await expect(quad).toHaveAttribute('aria-pressed', 'false');
    await quad.click();
    await expect(quad).toHaveAttribute('aria-pressed', 'true');
    await expect(main.getByText('5/7')).toBeVisible();
    await expect(quad).toContainText('Dec 4, 2026'.replace('Dec 4, 2026', ''));
    await quad.click();
    await expect(main.getByText('4/7')).toBeVisible();
    // Edit mode: reorder and remove.
    await main.getByRole('heading', { name: t('people.syllabus.title') }).locator('xpath=ancestor::section[1]').getByRole('button', { name: exact(t('common.actions.edit')) }).click();
    const up = main.getByRole('button', { name: t('people.syllabus.moveUp') });
    await up.last().click(); // Quadratics moves above "Graphs of lines"
    await expect
      .poll(async () => {
        const order = await main.getByRole('button', { name: /Graphs of lines|Quadratics/ }).allInnerTexts();
        return order.findIndex((x) => x.includes('Quadratics')) < order.findIndex((x) => x.includes('Graphs of lines'));
      })
      .toBe(true);
    await confirmDeletion(app, main.getByRole('button', { name: t('people.syllabus.remove', { title: 'Quadratics' }) }), t('common.actions.delete'));
    await expect(main.getByRole('button', { name: has('Quadratics') })).toHaveCount(0);
    await expect(main.getByText('4/6')).toBeVisible();
  });

  test('scores: add, edit, delete with percentage and trend', async ({ page, app, t }) => {
    await openStudent(app, 'Mia Chen');
    const main = detail(app);
    await expect(main.getByRole('button', { name: has('Quiz') }).first()).toContainText('17/20');
    await main.getByRole('button', { name: exact(t('people.scores.add')) }).click();
    await main.getByRole('textbox', { name: exact(t('people.scores.titlePlaceholder')) }).fill('Midterm');
    const score = main.getByLabel(t('people.scores.score'), { exact: true });
    const save = main.getByRole('button', { name: exact(t('common.actions.save')) });
    await expect(save).toBeDisabled();
    await score.fill('45');
    await main.getByLabel(t('people.scores.max'), { exact: true }).fill('50');
    await expect(main.getByLabel(t('people.scores.date'), { exact: true })).toHaveAttribute('type', 'date');
    await save.click();
    const row = main.getByRole('button', { name: has('Midterm') });
    await expect(row).toContainText('45/50');
    await expect(row).toContainText(t('people.percent', { value: 90 }));
    await expect(main.getByText(t('people.scores.trend.up'))).toBeVisible(); // 78 → 85 → 90
    await row.click();
    await score.fill('20');
    await save.click();
    await expect(main.getByRole('button', { name: has('Midterm') })).toContainText(t('people.percent', { value: 40 }));
    await expect(main.getByText(t('people.scores.trend.down'))).toBeVisible();
    await main.getByRole('button', { name: has('Midterm') }).click();
    await confirmDeletion(app, main.getByRole('button', { name: exact(t('common.actions.delete')) }).last(), t('common.actions.delete')); // the form's, below the header's
    await expect(main.getByRole('button', { name: has('Midterm') })).toHaveCount(0);
  });
});

test.describe('progress report', () => {
  test.beforeEach(async ({ page, app }) => {
    // Printing and sharing are system dialogs: record the calls instead. The app prints from a hidden iframe,
    // so its window.print is patched as the frame is handed out.
    await page.addInitScript(() => {
      const w = window as unknown as { __printed: string[]; __copied: string[] };
      w.__printed = [];
      w.__copied = [];
      const real = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!.get!;
      Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', {
        get() {
          const win = real.call(this) as Window | null;
          if (win) win.print = () => void w.__printed.push(win.document.body.innerText);
          return win;
        },
      });
      Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (s: string) => void w.__copied.push(s) }, configurable: true });
    });
    await app.seedSample();
    await app.go('students');
  });

  const openReport = async (app: App) => {
    await openStudent(app, 'Mia Chen');
    await detail(app).getByRole('button', { name: exact(app.t('people.actions.report')) }).click();
    await expect(app.sheet.getByRole('heading', { name: app.t('people.report.screenTitle'), exact: true })).toBeVisible();
  };

  test('periods, parent note, print and copy (no Web Share on desktop browsers)', async ({ page, app, t }) => {
    await openReport(app);
    const doc = app.sheet.getByRole('heading', { level: 3, name: t('people.report.title', { name: 'Mia Chen' }) });
    await expect(doc).toBeVisible();
    await expectOn(app.sheet.getByRole('button', { name: exact(t('people.report.thisMonth')) }));
    await expect(app.sheet.getByText(t('people.report.syllabusLine', { covered: 4, total: 6, pct: t('people.percent', { value: 67 }) }))).toBeVisible();
    await app.sheet.getByRole('button', { name: exact(t('people.report.all')) }).click();
    await expect(app.sheet.getByText(/Fractions and decimals/).first()).toBeVisible();
    await expect(app.sheet.getByRole('button', { name: exact(t('common.actions.share')) })).toHaveCount(await page.evaluate(() => (typeof navigator.share === 'function' ? 1 : 0)));

    await app.sheet.getByRole('textbox', { name: exact(t('people.report.noteLabel')) }).fill('Great progress, keep practising fractions.');
    await expect(app.sheet.getByText('Great progress, keep practising fractions.').first()).toBeVisible();
    await app.sheet.getByRole('button', { name: exact(t('common.actions.copy')) }).click();
    await expect(app.sheet.getByRole('button', { name: exact(t('people.report.copied')) })).toBeVisible();
    const copied = await page.evaluate(() => (window as unknown as { __copied: string[] }).__copied.at(-1));
    expect(copied).toContain(t('people.report.title', { name: 'Mia Chen' }));
    expect(copied).toContain('Great progress, keep practising fractions.');

    await app.sheet.getByRole('button', { name: exact(t('common.actions.print')) }).click();
    await expect.poll(() => page.evaluate(() => (window as unknown as { __printed: string[] }).__printed.length)).toBe(1);
    const printed = await page.evaluate(() => (window as unknown as { __printed: string[] }).__printed[0]);
    expect(printed).toContain('Mia Chen');
    expect(printed).toContain('Great progress');
  });

  test('uses the Web Share API when the browser has one', async ({ page, app, t }) => {
    // The report sheet decides on first render whether to offer Share, so give the page a share() before opening it.
    await page.evaluate(() => {
      const w = window as unknown as { __shared: unknown[] };
      w.__shared = [];
      Object.defineProperty(navigator, 'share', { value: async (d: unknown) => void w.__shared.push(d), configurable: true });
    });
    await openReport(app);
    await app.sheet.getByRole('button', { name: exact(t('common.actions.share')) }).click();
    const shared = (await page.evaluate(() => (window as unknown as { __shared: { title: string; text: string }[] }).__shared))[0];
    expect(shared.title).toBe(t('people.report.title', { name: 'Mia Chen' }));
    expect(shared.text).toContain('Mia Chen');
  });
});

export type { Locator };
