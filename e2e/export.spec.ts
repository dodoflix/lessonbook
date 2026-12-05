/**
 * Every export format tells the same story as the screens. The hand-computed account from `integritySeed` / `FIGURES` is restored,
 * then Excel, CSV (comma and semicolon, one file and a .zip), JSON and the printable PDF are downloaded and read back with readers
 * that share no code with the app: totals must equal Earnings, per-account balances the Earnings lists.
 */
import { type App, exact } from './app';
import { type Cell, cents, choose, exportFile, openExport, readXlsx, serial, submit, sum, unzip } from './exports';
import { expect, test } from './fixtures';
import { money, parseCsv } from './format';
import { type Lang } from './i18n';
import { expectAccessible, expectStable } from './quality';
import { FIGURES, integritySeed } from './snapshot';
import { pickRadio } from './ui';

const BALANCE_OF: Record<string, string> = { 'Ece Şahin': 's-ece', 'Ali Çelik': 's-ali', 'Can Öz': 's-can', 'Deniz Aydın': 's-deniz', 'Elif Demir': 's-elif', 'Mert Kaya': 's-mert', 'IELTS Akşam': 'g-ielts' };
const cur = (lang: Lang) => (lang === 'tr' ? 'TRY' : 'USD');

for (const locale of ['en-US', 'tr-TR'] as const) {
  test.describe(`export (${locale})`, () => {
    test.use({ locale });

    test.beforeEach(async ({ app, lang }) => {
      await app.seedEmpty();
      await app.restore(integritySeed(lang));
      await app.go('money');
    });

    const names = (app: App) => ['lessons', 'payments', 'summary'].map((k) => app.t(`money.export.what.${k}`));
    const file = (app: App, k: string) => app.t(`money.export.file.${k}`);

    test('Excel: December’s lessons as real cells, adding up to Earnings', async ({ app, t }) => {
      await openExport(app);
      const f = await exportFile(app); // the defaults: lessons, Excel, the period on screen
      expect(f.name).toBe(`lessonbook-${file(app, 'lessons')}-2026-12-01_2026-12-31.xlsx`);
      const [sheet, ...rest] = readXlsx(f.bytes);
      expect(rest).toHaveLength(0);
      expect(sheet.name).toBe(t('money.export.what.lessons'));
      expect(sheet.rows[0]).toEqual(['date', 'time', 'who', 'topic', 'duration', 'lessons', 'rate', 'amount', 'status'].map((k) => t(`money.csv.${k}`)));
      const done = t('money.status.done');
      expect(sheet.rows.slice(1)).toEqual([
        [serial('2026-12-01'), '17:00', 'Ali Çelik', 'Kuvvet', 90, null, 60, 90, done],
        [serial('2026-12-02'), '16:00', 'Ece Şahin', 'Türev', 80, 2, 25, 50, done],
        [serial('2026-12-02'), '18:00', '9-A Matematik', 'Üçgenler', 60, null, 20, 40, done],
        [serial('2026-12-03'), '15:00', 'Can Öz', null, 60, null, 40, 40, t('money.status.no_show')],
        [serial('2026-12-03'), '17:00', 'Ali Çelik', null, 60, null, 60, 0, t('money.status.cancelled')],
        [serial('2026-12-03'), '18:30', 'IELTS Akşam', 'Essay', 90, null, 80, 120, done],
        [serial('2026-12-04'), null, 'Ece Şahin', 'İntegral', 60, null, 50, 50, done],
        [serial('2026-12-04'), '08:00', 'Can Öz', 'Mol', 120, 3, 15, 45, done],
      ]);
      expect(sum(sheet.rows.slice(1).map((r) => cents(r[7])))).toBe(FIGURES.december.earned);
    });

    test('Excel, everything: a sheet each for lessons, payments and the summary; totals and balances match the screens', async ({ app, t }) => {
      await openExport(app);
      const f = await exportFile(app, { what: 'all', format: 'xlsx' });
      const sheets = readXlsx(f.bytes);
      expect(sheets.map((s) => s.name)).toEqual(names(app));
      expect(f.name).toBe(`lessonbook-${file(app, 'all')}-2026-12-01_2026-12-31.xlsx`);
      const [lessons, payments, summary] = sheets.map((s) => s.rows.slice(1));
      expect(sum(lessons.map((r) => cents(r[7])))).toBe(FIGURES.december.earned);
      expect(payments).toHaveLength(5);
      expect(sum(payments.map((r) => cents(r[2])))).toBe(FIGURES.december.received);
      // Per student and group: billed and received add up to the period, the balance is the all-time one Earnings lists as owed.
      expect(sum(summary.map((r) => cents(r[4])))).toBe(FIGURES.december.earned);
      expect(sum(summary.map((r) => cents(r[5])))).toBe(FIGURES.december.received);
      expect(summary.map((r) => [r[0], cents(r[6])]).sort()).toEqual(Object.entries(BALANCE_OF).map(([name, id]) => [name, FIGURES.balance[id]]).sort());
      expect(summary.find((r) => r[0] === 'IELTS Akşam')!.slice(1)).toEqual([t('money.csv.group'), 1, 90, 120, 50, 70]);
      expect(summary.find((r) => r[0] === 'Ece Şahin')!.slice(2, 6)).toEqual([3, 140, 100, 20]); // lessons, minutes, billed, received in December
    });

    test('CSV: the separator follows the language, the decimal mark follows the separator, totals are the same either way', async ({ app, lang }) => {
      const semicolon = lang === 'tr';
      for (const delimiter of ['default', 'other'] as const) {
        await openExport(app);
        const use = delimiter === 'default' ? undefined : semicolon ? 'comma' : 'semicolon';
        const f = await exportFile(app, { what: 'payments', format: 'csv', delimiter: use });
        const sep = (use ? use === 'semicolon' : semicolon) ? ';' : ',';
        expect(f.name).toBe(`lessonbook-${file(app, 'payments')}-2026-12-01_2026-12-31.csv`);
        expect(f.text.startsWith('\uFEFF')).toBe(true); // BOM: spreadsheets read UTF-8
        const rows = parseCsv(f.text, sep);
        expect(rows).toHaveLength(6);
        for (const r of rows.slice(1)) expect(r[2]).toMatch(sep === ';' ? /^\d+,\d\d$/ : /^\d+\.\d\d$/);
        expect(sum(rows.slice(1).map((r) => cents(r[2])))).toBe(FIGURES.december.received);
      }
    });

    test('CSV, everything: a .zip with one CSV for each dataset', async ({ app, t }) => {
      await openExport(app);
      const f = await exportFile(app, { what: 'all', format: 'csv', delimiter: 'comma' });
      expect(f.name).toBe(`lessonbook-${file(app, 'all')}-2026-12-01_2026-12-31.zip`);
      const files = unzip(f.bytes);
      expect([...files.keys()]).toEqual(['lessons', 'payments', 'summary'].map((k) => `${file(app, k)}.csv`));
      const [lessons, payments, summary] = [...files.values()].map((b) => parseCsv(b.toString('utf8')));
      expect(lessons[0]).toContain(t('money.csv.amount'));
      expect(sum(lessons.slice(1).map((r) => cents(r[7])))).toBe(FIGURES.december.earned);
      expect(sum(payments.slice(1).map((r) => cents(r[2])))).toBe(FIGURES.december.received);
      expect(summary).toHaveLength(8); // header + the seven students and groups billed, paid or owing
    });

    test('JSON: ISO dates, cents and formatted amounts, and the totals Earnings shows', async ({ app, lang }) => {
      await openExport(app);
      const f = await exportFile(app, { what: 'all', format: 'json' });
      expect(f.name).toBe(`lessonbook-${file(app, 'all')}-2026-12-01_2026-12-31.json`);
      const json = JSON.parse(f.text);
      expect(json).toMatchObject({ app: 'lessonbook', currency: cur(lang), period: { from: '2026-12-01', to: '2026-12-31' }, owner: null });
      expect(json.totals).toEqual({ billedCents: FIGURES.december.earned, receivedCents: FIGURES.december.received, lessons: FIGURES.december.lessons, minutes: FIGURES.december.minutes, balanceCents: FIGURES.outstanding });
      expect(json.lessons).toHaveLength(8);
      expect(sum(json.lessons.map((l: { amountCents: number }) => l.amountCents))).toBe(FIGURES.december.earned);
      expect(sum(json.payments.map((p: { amountCents: number }) => p.amountCents))).toBe(FIGURES.december.received);
      const ielts = json.lessons.find((l: { who: string }) => l.who === 'IELTS Akşam');
      expect(ielts).toMatchObject({ date: '2026-12-03', time: '18:30', topic: 'Essay', duration: 90, rateCents: 8000, amountCents: 12000 });
      expect(ielts.amountFormatted.replace(/\s/g, ' ')).toBe(money(12000, cur(lang), lang).replace(/\s/g, ' '));
      expect(json.summary).toHaveLength(7);
    });

    test('PDF: opens the print document with the figures, each table and its total', async ({ page, app, t, lang }) => {
      await page.addInitScript(() => {
        window.print = () => {
          window.top!.name = String(Number(window.top!.name || 0) + 1);
        };
      });
      await openExport(app);
      await choose(app, { what: 'all', format: 'pdf' });
      await submit(app).click();
      await expect(app.dialogs).toHaveCount(0);
      await expect.poll(() => page.evaluate(() => window.name)).toBe('1');
      const html = (await page.locator('iframe').last().getAttribute('srcdoc')) ?? '';
      const text = html.replace(/<style[\s\S]*<\/style>/, '').replace(/<[^>]+>/g, ' ').replace(/&#(\d+);/g, (_, n: string) => String.fromCharCode(Number(n))).replace(/[\s\u00a0\u202f]+/g, ' ');
      const m = (c: number) => money(c, cur(lang), lang).replace(/[\s\u00a0\u202f]+/g, ' ');
      expect(html).toContain(`lang="${lang}"`);
      expect(text).toContain(t('money.export.docTitle'));
      expect(text).toContain(`${t('money.summary.earned')} ${m(FIGURES.december.earned)}`);
      expect(text).toContain(`${t('money.summary.received')} ${m(FIGURES.december.received)}`);
      expect(text).toContain(`${t('money.summary.outstanding')} ${m(FIGURES.outstanding)}`);
      for (const n of names(app)) expect(text).toContain(n);
      expect(text).toContain(`${t('money.export.total')} ${m(FIGURES.december.earned)}`); // the lessons table's total row
      expect(text).toContain('Essay');
    });

    test('Period: follows the screen, fills its dates in, flips to Custom when edited, and All time reaches the first and last day on file', async ({ page, app, t, lang }) => {
      await page.getByRole('button', { name: exact(t('money.nav.prev', { period: t('money.period.month').toLowerCase() })) }).click();
      await openExport(app);
      const from = app.sheet.getByLabel(t('money.export.period.from'), { exact: true });
      const to = app.sheet.getByLabel(t('money.export.period.to'), { exact: true });
      const radio = (k: string) => app.sheet.getByRole('radio', { name: exact(t(`money.export.period.${k}`)) });
      await expect(radio('current')).toBeChecked();
      await expect(from).toHaveValue('2026-11-01');
      await expect(to).toHaveValue('2026-11-30');

      const seed = integritySeed(lang);
      const dates = [...(seed.lessons ?? []), ...(seed.payments ?? [])].map((r) => String(r.date)).sort();
      await pickRadio(radio('all'));
      await expect(from).toHaveValue(dates[0]);
      await expect(to).toHaveValue(dates.at(-1)!);

      await from.fill('2026-12-02');
      await expect(radio('custom')).toBeChecked();
      await to.fill('2026-12-03');
      const f = await exportFile(app, { format: 'csv', delimiter: 'comma' });
      expect(f.name).toBe(`lessonbook-${file(app, 'lessons')}-2026-12-02_2026-12-03.csv`);
      expect(parseCsv(f.text).slice(1).map((r) => r[0])).toEqual(['2026-12-02', '2026-12-02', '2026-12-03', '2026-12-03', '2026-12-03']);

      // All time, as a file: every lesson on record.
      await openExport(app);
      const everything = await exportFile(app, { period: 'all', format: 'json' });
      expect(everything.name).toBe(`lessonbook-${file(app, 'lessons')}-${dates[0]}_${dates.at(-1)}.json`);
      expect(JSON.parse(everything.text).lessons).toHaveLength(seed.lessons!.length);
    });

    test('a student’s export: their lessons, payments and balance; a group’s: its lessons, and a balance only when billed as a whole', async ({ app, t }) => {
      const all = async (path: string) => {
        await app.open(path);
        await app.page.getByRole('main').getByRole('button', { name: exact(t('money.export.title')) }).click();
        await expect(app.sheet).toBeVisible();
        const f = await exportFile(app, { format: 'xlsx' }); // defaults for one person: everything, all time
        const [lessons, payments, summary] = readXlsx(f.bytes).map((s) => s.rows.slice(1));
        return { name: f.name, lessons, payments, summary };
      };
      const ece = await all('students/s-ece');
      expect(ece.name).toMatch(new RegExp(`^lessonbook-${file(app, 'all')}-ece-sahin-\\d{4}-\\d\\d-\\d\\d_\\d{4}-\\d\\d-\\d\\d\\.xlsx$`));
      expect(ece.lessons.every((r) => r[2] === 'Ece Şahin')).toBe(true); // she was absent from the group lesson, so it is not hers
      expect(ece.summary).toHaveLength(1);
      const [name, kind, , , billed, received, balance] = ece.summary[0];
      expect([name, kind]).toEqual(['Ece Şahin', t('money.csv.student')]);
      expect(cents(balance)).toBe(FIGURES.balance['s-ece']);
      expect(cents(billed) - cents(received)).toBe(cents(balance));
      expect(sum(ece.lessons.map((r) => cents(r[7])))).toBe(cents(billed));
      expect(sum(ece.payments.map((r) => cents(r[2])))).toBe(cents(received));
      expect(ece.payments.every((r) => r[1] === 'Ece Şahin')).toBe(true);

      // Mert pays his half of the group lesson: its row shows 20.00 of the 40.00, and he is 30.00 in credit.
      const mert = await all('students/s-mert');
      expect(mert.lessons.map((r) => [r[2], r[3], cents(r[7])])).toEqual([['9-A Matematik', 'Üçgenler', 2000]]);
      expect(mert.summary.map((r) => [r[0], cents(r[4]), cents(r[5]), cents(r[6])])).toEqual([['Mert Kaya', 2000, 5000, FIGURES.balance['s-mert']]]);

      const ielts = await all('students/group/g-ielts');
      expect(ielts.summary.map((r) => [r[0], r[1], cents(r[4]), cents(r[5]), cents(r[6])])).toEqual([['IELTS Akşam', t('money.csv.group'), 12000, 5000, FIGURES.balance['g-ielts']]]);
      expect(ielts.lessons.map((r) => r[3])).toEqual(['Essay']);

      const nine = await all('students/group/g-9a');
      expect(nine.summary).toHaveLength(1);
      expect(nine.summary[0][6]).toBeNull(); // billed per student: the students owe, the group does not
      expect(sum(nine.lessons.map((r) => cents(r[7])))).toBe(cents(nine.summary[0][4]));
      expect(nine.payments).toHaveLength(0);
    });

    test('Settings → Data lists the earnings export beside the calendar and backup exports', async ({ page, app, t, lang }) => {
      await app.go('settings');
      await expect(page.getByRole('button', { name: exact(t('settings.backup.export')) })).toBeVisible();
      const [ics] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: exact(t('calendar.export')) }).click()]);
      expect(ics.suggestedFilename()).toBe('lessonbook-schedule.ics');
      await page.getByRole('button', { name: exact(t('money.export.action')) }).click();
      await expect(app.sheet).toBeVisible();
      const from = app.sheet.getByLabel(t('money.export.period.from'), { exact: true });
      const seed = integritySeed(lang);
      await expect(from).toHaveValue([...(seed.lessons ?? []), ...(seed.payments ?? [])].map((r) => String(r.date)).sort()[0]); // no period behind this sheet: it starts as All time
    });

    test('the sheet is accessible and switching format does not move anything', async ({ page, app, t }) => {
      await openExport(app);
      await expectAccessible(page, 'export sheet', 'dialog[open]');
      for (const format of ['csv', 'pdf', 'json', 'xlsx'] as const) await expectStable(page, () => pickRadio(app.sheet.getByRole('radio', { name: exact(t(`money.export.format.${format}`)) })), `format ${format}`);
      await expect(app.sheet.getByRole('radio', { name: exact(t('money.export.delimiter.comma')) })).toBeDisabled(); // only CSV has a separator
    });
  });
}
