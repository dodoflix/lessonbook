// Touch: the kit controls, tapped at their label, thumb, edge and hit-area limits.
import { exact, has } from '../app';
import { expect, test } from '../fixtures';
import { confirmChange, pickOwner } from '../flows';
import { expectOn } from '../ui';
import { box, centre, hitAt, tap, tapAt, tapLog } from '../touch';

test.beforeEach(async ({ app }) => {
  await app.seedSample();
});

test('Segmented: label, selected thumb and segment edge all switch', async ({ page, app, t }) => {
  await app.go('students');
  const label = (key: string) => page.locator('label', { hasText: exact(t(key)) }).first();
  const radio = (key: string) => page.getByRole('radio', { name: exact(t(key)) });

  await tap(label('people.list.groups'));
  await expect(radio('people.list.groups')).toBeChecked();
  await tap(label('people.list.students'));
  await expect(radio('people.list.students')).toBeChecked();

  // The thumb sits over the selected segment: touching it still lands on that segment's label.
  const thumb = page.locator('[class*="_thumb_"]').first();
  await tapAt(page, await centre(thumb), label('people.list.students'));
  await expect(radio('people.list.students')).toBeChecked();

  // Three pixels inside the far segment's left edge.
  const g = await box(label('people.list.groups'));
  await tapAt(page, { x: g.x + 3, y: g.y + g.height / 2 }, label('people.list.groups'));
  await expect(radio('people.list.groups')).toBeChecked();
  const s = await box(label('people.list.students'));
  await tapAt(page, { x: s.x + s.width - 3, y: s.y + s.height / 2 }, label('people.list.students'));
  await expect(radio('people.list.students')).toBeChecked();
});

test('Toggle: its label, its switch and the far end of its row all flip it', async ({ app, t }) => {
  // The Billable switch of the Log sheet (Settings' switches are disabled where notifications are unsupported, e.g. WebKit).
  await tapLog(app);
  await pickOwner(app, 'Noah');
  await tap(app.sheet.getByRole('button', { name: has('×') })); // the price line expands the rate and Billable controls
  const sw = app.sheet.getByRole('switch', { name: t('capture.log.billable') });
  const row = sw.locator('xpath=ancestor::label[1]');
  const flip = async (act: () => Promise<void>) => {
    const was = await sw.isChecked();
    await act();
    await expect.poll(() => sw.isChecked()).toBe(!was);
  };
  const b = await box(row);
  const page = app.page;
  await flip(() => tapAt(page, { x: b.x + 12, y: b.y + b.height / 2 }, row));
  await flip(async () => tap(sw));
  await flip(() => tapAt(page, { x: b.x + b.width - 3, y: b.y + b.height / 2 }, row));
});

test('Chip: 44px hit area although the pill is smaller; tapping sets it pressed', async ({ page, app, t }) => {
  await tapLog(app);
  const chip = app.sheet.getByRole('button', { name: exact(t('common.duration.m', { m: 30 })) });
  const b = await box(chip);
  const cy = b.y + b.height / 2;
  const cx = b.x + b.width / 2;
  await tapAt(page, { x: cx, y: cy - 21 }, chip);
  await expectOn(chip);
  const other = app.sheet.getByRole('button', { name: exact(t('common.days.yesterday')) });
  const o = await box(other);
  await tapAt(page, { x: o.x + o.width / 2, y: o.y + o.height / 2 + 21 }, other);
  await expectOn(other);
  await expectOn(chip); // a different group: the duration stays
});

test('Select: opens a picker, a tapped option sticks and is the one highlighted next time', async ({ page, app }) => {
  await app.go('settings');
  const trigger = page.getByRole('main').locator('button[aria-haspopup="dialog"]').first();
  await tap(trigger);
  await expect(app.dialogs).toHaveCount(1);
  const options = app.dialogs.last().getByRole('option');
  const picked = options.nth(2);
  const text = (await picked.innerText()).split('\n')[0];
  await tap(picked);
  await confirmChange(app); // the Settings picker is the currency, which asks before relabelling amounts
  await expect(app.dialogs).toHaveCount(0);
  await expect(trigger).toContainText(text);
  await tap(trigger);
  await expect(app.dialogs.last().getByRole('option').nth(2)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Escape');
  await expect(app.dialogs).toHaveCount(0);
});

test('Field: a tap focuses it and typing fills it', async ({ page, app, t }) => {
  await app.go('settings');
  const name = page.getByLabel(t('settings.profile.name'), { exact: true });
  await tap(name);
  await expect(name).toBeFocused();
  await name.fill('Zed');
  await expect(name).toHaveValue('Zed');
});

test('date and time fields fill their column and take a value', async ({ app, t }) => {
  await tapLog(app);
  await pickOwner(app, 'Noah'); // the Date and Time chips appear once there is a lesson to date
  for (const [key, type, value] of [
    ['capture.log.date', 'date', '2026-12-01'],
    ['capture.log.time', 'time', '14:30'],
  ] as const) {
    await tap(app.sheet.getByRole('button', { name: exact(t(key)) }));
    const input = app.sheet.locator(`input[type=${type}]`);
    await expect(input).toBeVisible();
    // The field starts at its column's left edge and runs to the right edge, leaving room for at most a 44px clear button.
    const [left, right] = await input.evaluate((el) => {
      const r = el.getBoundingClientRect();
      const p = el.parentElement!.getBoundingClientRect();
      return [r.left - p.left, p.right - r.right];
    });
    expect(left, `${type} input left gap`).toBeLessThanOrEqual(2);
    expect(right, `${type} input right gap (column minus a 44px clear button)`).toBeLessThanOrEqual(52);
    // Touching a date/time field opens the OS picker (out of the page's hands); check it can be hit, then fill it.
    const c = await centre(input);
    expect((await hitAt(app.page, c, input)).ok, `${type} input is covered at its centre`).toBe(true);
    await input.fill(value);
    await expect(input).toHaveValue(value);
  }
});
