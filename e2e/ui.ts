// Small interaction helpers for kit widgets, written against their HTML semantics.
import { type Locator, type Page, expect } from '@playwright/test';

import { has } from './app';

/** Kit `Select`: the trigger is a button named by its label; the picker is a searchable listbox in a dialog. */
export async function choose(page: Page, label: string | RegExp, option: string | RegExp, search?: string, within: Page | Locator = page) {
  const open = page.locator('dialog[open]');
  const before = await open.count();
  await within.getByRole('button', { name: label, expanded: false }).click();
  await expect(open).toHaveCount(before + 1);
  const picker = open.last();
  if (search !== undefined) await picker.getByRole('combobox').fill(search);
  await picker.getByRole('option', { name: typeof option === 'string' ? has(option) : option }).first().click();
  await expect(open).toHaveCount(before);
}

/** Kit `Chip`/`Segmented`/radio tile "is on" regardless of how it is exposed (pressed, checked, selected). */
export async function isOn(l: Locator) {
  return l.evaluate((el) => {
    const input = el instanceof HTMLInputElement ? el : el.querySelector('input');
    if (input && (input.type === 'radio' || input.type === 'checkbox')) return input.checked;
    return ['aria-pressed', 'aria-checked', 'aria-selected', 'aria-current'].some((a) => el.getAttribute(a) === 'true' || el.getAttribute(a) === 'page');
  });
}

export const expectOn = async (l: Locator, on = true) => expect.poll(() => isOn(l)).toBe(on);

/** Today at 10:00 in the test time zone as the page sees it, to assert the frozen clock took effect. */
export const pageDate = (page: Page) => page.evaluate(() => new Date().toString());

/** Segmented / radio tile: the native radio is visually covered by its tile, so click through it, then check it took. */
export async function pickRadio(radio: Locator) {
  await radio.click({ force: true });
  await expect(radio).toBeChecked();
}
