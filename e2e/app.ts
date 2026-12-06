import { type Locator, type Page, expect } from '@playwright/test';

import type { Lang, T } from './i18n';
import { esc } from './format';
import { type Seed, bulkSeed, snapshotJson } from './snapshot';

/** Whole-name match for a translated template with a `{{name}}`-style placeholder ("Record payment from {{name}}", "{{name}} ödemesini kaydet"). */
export const templated = (app: { t: T }, key: string, v = 'name') => new RegExp(`^${esc(app.t(key, { [v]: '@@' })).replace('@@', '.+')}$`, 'i');

/** Case-insensitive substring match for accessible names, tolerant of extra words (counts, hints). */
export const has = (s: string) => new RegExp(esc(s), 'i');
/** Whole-name match. */
export const exact = (s: string) => new RegExp(`^${esc(s)}$`, 'i');

/** Thin page helper: navigation and onboarding. Everything else locates by role/label in the specs. */
export class App {
  constructor(
    readonly page: Page,
    readonly t: T,
    readonly lang: Lang,
    readonly isPhone: boolean,
  ) {}

  /** Wait until the database is open and the first screen rendered (the loading spinner is `aria-busy`). */
  async ready() {
    await this.page.waitForFunction(() => (document.querySelector('#root')?.childElementCount ?? 0) > 0 && !document.querySelector('[aria-busy="true"]'));
  }

  /** Navigate to an app path (relative to /lessonbook/) and wait for the app. */
  async open(path = '') {
    await this.page.goto(path);
    await this.ready();
  }

  /** In-app navigation tabs: sidebar link on wide screens, bottom bar on phones (Settings is behind the gear there). */
  tab(name: 'today' | 'calendar' | 'students' | 'money' | 'settings'): Locator {
    const label = { today: 'common.tabs.today', calendar: 'ui.nav.calendar', students: 'common.tabs.students', money: 'common.tabs.earnings', settings: 'common.tabs.settings' }[name];
    // The sidebar and the bottom bar are both in the DOM; only the one for this viewport is visible (and so exposed).
    // The phone's Settings link also names a Drive state when there is one ("Settings, Google Drive needs reconnecting").
    const text = this.t(label);
    return this.page.getByRole('link', { name: name === 'settings' ? new RegExp(`^${esc(text)}(, .+)?$`, 'i') : exact(text) }).first();
  }

  async go(name: Parameters<App['tab']>[0]) {
    // Without a sidebar Settings is the gear in every tab page header; start from Today if this page has none.
    if (name === 'settings' && !(await this.tab('settings').isVisible())) await this.tab('today').click();
    await this.tab(name).click();
  }

  /** The open sheet (outermost dialog: a picker opened from a sheet is nested inside it). */
  get sheet() {
    return this.page.locator('dialog[open]').first();
  }

  /** Every open dialog, sheets and pickers. */
  get dialogs() {
    return this.page.locator('dialog[open]');
  }

  /** The workspace shell is up (its tab links are visible). */
  async expectShell() {
    await expect(this.tab('today')).toBeVisible();
  }

  /** Onboarding: first launch shows it before the workspace. */
  get onboarding() {
    return this.page.getByRole('heading', { name: has(this.t('onboarding.welcome.title')) });
  }

  /** Walk through onboarding quickly (skipping every optional step) and land on Today with the sample data. */
  async seedSample() {
    const { page, t } = this;
    await this.open();
    await page.getByRole('button', { name: has(t('onboarding.next')) }).click(); // welcome
    await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click(); // keep it local
    await page.getByRole('button', { name: exact(t('onboarding.skip')) }).click(); // "Skip setup" jumps to the finish step
    await page.getByRole('button', { name: has(t('onboarding.finish.sample')) }).click();
    await expect(this.tab('today')).toBeVisible();
    await this.ready();
  }

  /** Onboarding without sample data: an empty workspace. */
  async seedEmpty() {
    const { page, t } = this;
    await this.open();
    await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
    await page.getByRole('button', { name: has(t('onboarding.sync.localTitle')) }).click();
    await page.getByRole('button', { name: exact(t('onboarding.skip')) }).click();
    await page.getByRole('button', { name: has(t('onboarding.finish.start')) }).click();
    await expect(this.tab('today')).toBeVisible();
    await this.ready();
  }

  /** Merge `data` into the workspace through Settings → Restore backup; waits for the "Restored N records" message. */
  async restore(data: Seed) {
    const { page, t } = this;
    await this.go('settings');
    await page.locator('input[type=file]').setInputFiles({ name: 'backup.json', mimeType: 'application/json', buffer: Buffer.from(snapshotJson(data)) });
    await page.getByRole('button', { name: exact(t('settings.backup.merge')) }).click();
    await expect(page.getByRole('status').filter({ hasText: new RegExp(esc(t('settings.backup.done', { count: 99 })).replace('99', '\\d+')) })).toBeVisible();
  }

  /** Sample data plus `bulkSeed()` (60 students, 8 groups, 180 lessons): enough for every list and page to overflow. Lands on Today. */
  async seedBulk() {
    await this.seedSample();
    await this.restore(bulkSeed());
    await this.go('today');
    await this.ready();
  }
}
