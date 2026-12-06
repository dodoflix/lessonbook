import type { BrowserContext, Page } from '@playwright/test';

import { App, exact, has } from './app';
import { confirmDeletion } from './flows';
import { expect, requirePersistence, test } from './fixtures';
import type { FakeGoogle } from './google';
import type { Lang, T } from './i18n';
import { snapshotJson, TEACHER } from './snapshot';

const LOCALES: [Lang, string][] = [['en', 'en-US'], ['tr', 'tr-TR']];

interface Device {
  page: Page;
  context: BrowserContext;
  app: App;
}

const connectButton = (page: Page, t: T) => page.getByRole('button', { name: has(t('settings.sync.connect')) });
const syncNowButton = (page: Page, t: T) => page.getByRole('button', { name: exact(t('settings.sync.syncNow')) });
const connectedTitle = (page: Page, t: T) => page.getByText(exact(t('settings.sync.connected')));
/** Text in the page body (the desktop sidebar badge repeats the status). */
const status = (page: Page, text: string) => page.getByRole('main').getByText(text, { exact: true });
const ago = (t: T) => t('settings.sync.lastSynced', { ago: t('settings.sync.ago.now') });

/** Settings → Connect Google: a full-page redirect to the (mocked) consent screen and back. */
async function connect(d: Device, t: T) {
  await d.app.go('settings');
  await connectButton(d.page, t).click();
  await expect(connectedTitle(d.page, t)).toBeVisible({ timeout: 20_000 });
  await expect(status(d.page, ago(t))).toBeVisible(); // the first round is done
}

/** "Sync now", then wait for the round to hit Drive and finish. */
async function syncNow(d: Device, t: T, google: FakeGoogle) {
  const before = google.log.length;
  const button = syncNowButton(d.page, t);
  await button.click();
  await expect.poll(() => google.log.length).toBeGreaterThan(before);
  await expect(button).toBeVisible(); // while a round runs the button hides its label behind a spinner
}

/** A device that joins an account that has data: onboarding connects, restores and skips the setup. */
async function joinByOnboarding(d: Device, t: T) {
  await d.app.open();
  await d.page.getByRole('button', { name: has(t('onboarding.next')) }).click();
  await d.page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
  await expect(d.page.getByRole('heading', { level: 1, name: t('onboarding.finish.backTitle') })).toBeVisible({ timeout: 20_000 });
  await d.page.getByRole('button', { name: t('onboarding.finish.start') }).click();
  await d.app.expectShell();
}

/**
 * Remember, across the redirect (sessionStorage survives it), any alert or sync-error text that ever appears in the DOM,
 * even for a frame: the connect flow must stay calm from the tap until the app is back.
 */
async function watchForErrors(page: Page, t: T) {
  const texts = [
    t('settings.sync.connectFailed'),
    t('onboarding.sync.failed'),
    ...(['offline', 'auth', 'scope', 'server', 'unknown'] as const).map((c) => t(`settings.sync.errors.${c}.message`)),
  ];
  await page.addInitScript((list) => {
    const check = () => {
      const leaves = [...(document.body?.querySelectorAll('*') ?? [])].filter((e) => !e.firstElementChild).map((e) => e.textContent?.trim());
      const hit = list.find((x) => leaves.includes(x)) ?? (document.querySelector('[role="alert"]') ? 'role=alert' : null); // whole-element matches: "Offline" is also a word in onboarding copy
      if (hit) sessionStorage.setItem('flashed-error', hit);
    };
    new MutationObserver(check).observe(document, { subtree: true, childList: true, characterData: true });
  }, texts);
}
const flashedError = (page: Page) => page.evaluate(() => sessionStorage.getItem('flashed-error'));

const student = (page: Page, name: string) => page.getByRole('link', { name: has(name) }).first();

async function addStudent(d: Device, t: T, name: string) {
  await d.app.go('students');
  await d.page.getByRole('button', { name: exact(t('people.list.addStudent')) }).first().click();
  await d.app.sheet.getByRole('textbox', { name: exact(t('people.form.name')) }).fill(name);
  await d.app.sheet.getByRole('button', { name: exact(t('common.actions.save')) }).click();
  await expect(d.app.sheet).toHaveCount(0);
  await expect(d.page.getByRole('heading', { level: 1, name })).toBeVisible(); // lands on the new student's page
}

async function setName(d: Device, t: T, name: string) {
  await d.app.go('settings');
  const field = d.page.getByRole('textbox', { name: exact(t('settings.profile.name')) });
  await field.fill(name);
  await field.blur();
}

const nameField = (page: Page, t: T) => page.getByRole('textbox', { name: exact(t('settings.profile.name')) });

for (const [lang, locale] of LOCALES) {
  test.describe(`sync (${lang})`, () => {
    test.use({ locale });

    test('connect from Settings: consent, status, and the first round writes this device’s file', async ({ page, context, app, t, google, isPhone }) => {
      await app.seedSample();
      requirePersistence(page);
      await app.go('settings');
      await expect(status(page, t('settings.sync.local'))).toBeVisible();
      await connectButton(page, t).click();

      await expect(connectedTitle(page, t)).toBeVisible({ timeout: 20_000 });
      await expect(page).toHaveURL(/\/settings\/?$/); // back where the sign-in started
      await expect(page.getByText(google.email!)).toBeVisible();
      await expect(status(page, ago(t))).toBeVisible();
      await expect(syncNowButton(page, t)).toBeVisible();
      expect(google.consents).toBe(1);
      expect([...google.tokens].every((h) => h.startsWith('Bearer fake-token'))).toBe(true);

      // Exactly one device file: ours, with the whole database in it.
      const files = google.snapshots();
      expect(files).toHaveLength(1);
      expect(files[0].name).toMatch(/^lessonbook-.+\.json$/);
      expect(files[0].snap.tables.students.filter((r) => (r as { deleted: number }).deleted === 0)).toHaveLength(6);

      if (!isPhone) await expect(page.getByRole('link', { name: has(t('settings.sync.badge.synced', { ago: t('settings.sync.ago.now') })) })).toBeVisible();

      // The connection survives a reload, and the token is not asked for again.
      await page.reload();
      await app.ready();
      await expect(connectedTitle(page, t)).toBeVisible();
      expect(google.consents).toBe(1);
      void context;
    });

    test('Connect shows "Opening Google…", never an error, before or after the redirect', async ({ page, app, t, google }) => {
      await app.seedEmpty();
      requirePersistence(page);
      await watchForErrors(page, t);
      await app.go('settings');
      await connectButton(page, t).click();
      await expect(connectedTitle(page, t)).toBeVisible({ timeout: 20_000 });
      await expect(status(page, ago(t))).toBeVisible();
      expect(google.consents).toBe(1);
      expect(await flashedError(page)).toBeNull();
    });

    test('onboarding: connecting shows no "couldn’t connect" before the redirect or on the way back', async ({ page, app, t, google }) => {
      await watchForErrors(page, t);
      await app.open();
      await page.getByRole('button', { name: has(t('onboarding.next')) }).click();
      await page.getByRole('button', { name: has(t('onboarding.sync.googleTitle')) }).click();
      await expect(page.getByText(t('onboarding.sync.connected', { account: google.email! }))).toBeVisible({ timeout: 20_000 });
      expect(google.consents).toBe(1);
      expect(await flashedError(page)).toBeNull();
    });

    test('Advanced: a custom Client ID is what Google is asked with', async ({ page, app, t, google }) => {
      void google; // installs the mocked consent screen
      await app.seedEmpty();
      requirePersistence(page);
      await app.go('settings');
      await page.getByRole('button', { name: has(t('settings.sync.advanced')) }).click();
      const id = page.getByRole('textbox', { name: exact(t('settings.sync.clientId')) });
      await expect(id).toBeVisible();
      await expect(page.getByRole('button', { name: has(t('settings.sync.howTo')) })).toBeVisible();
      await id.fill('my-own-id.apps.googleusercontent.com');
      const asked = page.waitForRequest((r) => r.url().startsWith('https://accounts.google.com/'));
      await connectButton(page, t).click();
      const url = new URL((await asked).url());
      expect(url.searchParams.get('client_id')).toBe('my-own-id.apps.googleusercontent.com');
      expect(url.searchParams.get('response_type')).toBe('token');
      expect(url.searchParams.get('scope')).toContain('drive.appdata');
      expect(url.searchParams.get('redirect_uri')).toMatch(/\/lessonbook\/oauth$/);
      await expect(connectedTitle(page, t)).toBeVisible({ timeout: 20_000 });
    });

    test('a second device joins by onboarding: restore skips setup and shows the data', async ({ page, app, t, lang, isPhone, google, newDevice }) => {
      await app.seedSample();
      requirePersistence(page);
      const a: Device = { page, context: page.context(), app };
      await connect(a, t);

      const { page: p2, context } = await newDevice();
      const b: Device = { page: p2, context, app: new App(p2, t, lang, isPhone) };
      await joinByOnboarding(b, t);
      await b.app.go('students');
      for (const n of ['Defne Arslan', 'Noah Johnson', 'Zeynep Kaya']) await expect(student(p2, n)).toBeVisible();
      await b.app.go('settings');
      await expect(connectedTitle(p2, t)).toBeVisible();
      // Both devices now have a file in the same Drive.
      expect(google.snapshots().map((f) => f.snap.deviceId).sort()).toHaveLength(2);
    });

    test('concurrent edits converge (last writer wins per record) and a delete propagates', async ({ page, app, t, lang, isPhone, google, newDevice }) => {
      test.slow(); // two devices, ~60 steps, five syncs: on a loaded WebKit CI runner every step takes 0.5-2 s and the run ends at ~47 s, just past the 45 s default
      await app.seedEmpty();
      requirePersistence(page);
      const a: Device = { page, context: page.context(), app };
      await addStudent(a, t, 'Ortak Öğrenci');
      await connect(a, t);

      const { page: p2, context } = await newDevice();
      const b: Device = { page: p2, context, app: new App(p2, t, lang, isPhone) };
      await joinByOnboarding(b, t);
      await b.app.go('students');
      await expect(student(p2, 'Ortak Öğrenci')).toBeVisible();
      await b.app.go('settings');
      await connectButton(p2, t).waitFor({ state: 'detached' }); // already connected by onboarding

      // Both change the same record offline from each other; B's clock is half an hour ahead (the token still lives), so B wins.
      await context.clock.setFixedTime(new Date('2026-12-04T10:30:00+03:00'));
      await setName(a, t, 'Ayşe (A)');
      await setName(b, t, 'Ayşe (B)');
      // Different records both survive: A adds a student, B adds another.
      await addStudent(a, t, 'Yalnız A');
      await addStudent(b, t, 'Yalnız B');

      await app.go('settings');
      await syncNow(a, t, google);
      await b.app.go('settings');
      await syncNow(b, t, google);
      await a.app.go('settings');
      await syncNow(a, t, google);

      await expect(nameField(page, t)).toHaveValue('Ayşe (B)');
      await expect(nameField(p2, t)).toHaveValue('Ayşe (B)');
      for (const p of [page, p2]) {
        const who = p === page ? a : b;
        await who.app.go('students');
        for (const n of ['Ortak Öğrenci', 'Yalnız A', 'Yalnız B']) await expect(student(p, n)).toBeVisible();
      }

      // A deletes the shared student; B sees it disappear after the next rounds.
      await a.app.go('students');
      await student(page, 'Ortak Öğrenci').click();
      await page.getByRole('button', { name: exact(t('common.actions.edit')) }).first().click();
      await confirmDeletion(app, app.sheet.getByRole('button', { name: exact(t('people.form.deleteStudent')) }), t('common.actions.delete'));
      await expect(app.sheet).toHaveCount(0);
      await a.app.go('settings');
      await syncNow(a, t, google);
      await b.app.go('settings');
      await syncNow(b, t, google);
      await b.app.go('students');
      await expect(student(p2, 'Ortak Öğrenci')).toHaveCount(0);
      await expect(student(p2, 'Yalnız A')).toBeVisible();
      await expect(student(p2, 'Yalnız B')).toBeVisible();
    });

    test('a file this app cannot read is skipped, counted, and does not block the rest', async ({ page, app, t, google }) => {
      google.put('lessonbook-broken.json', '{ not json');
      google.put('lessonbook-other.json', snapshotJson(TEACHER, 'other-device'));
      await app.seedEmpty();
      requirePersistence(page);
      await connect({ page, context: page.context(), app }, t);
      await expect(page.getByText(t('settings.sync.skipped', { count: 1 }))).toBeVisible();
      await app.go('students');
      await expect(student(page, 'Ece Şahin')).toBeVisible();
    });

    test('disconnect: back to this device only, Drive and local data untouched, no more requests', async ({ page, app, t, google }) => {
      await app.seedSample();
      requirePersistence(page);
      await connect({ page, context: page.context(), app }, t);
      const files = google.files.size;

      await page.getByRole('button', { name: exact(t('settings.sync.disconnect')) }).click();
      await expect(status(page, t('settings.sync.local'))).toBeVisible();
      await expect(connectButton(page, t)).toBeVisible();
      await expect(connectedTitle(page, t)).toHaveCount(0);
      expect(google.files.size).toBe(files); // nothing deleted from Drive
      await app.go('students');
      await expect(student(page, 'Defne Arslan')).toBeVisible();

      // A local change would normally sync after a few seconds: not any more.
      await setName({ page, context: page.context(), app }, t, 'Offline Ayşe');
      const calls = google.log.length;
      await page.waitForTimeout(6500);
      expect(google.log.length).toBe(calls);

      await page.reload();
      await app.ready();
      await expect(connectedTitle(page, t)).toHaveCount(0);

      // Connecting again works and picks up where we were.
      await connectButton(page, t).click();
      await expect(connectedTitle(page, t)).toBeVisible({ timeout: 20_000 });
      expect(google.consents).toBe(2);
    });
  });

  test.describe(`sync errors (${lang})`, () => {
    test.use({ locale });

    test.describe('insufficient scope', () => {
      test.use({ allowedErrors: [/403/] });

      test('403 insufficient scope: "Drive access not allowed", sign in again fixes it', async ({ page, app, t, google, isPhone }) => {
        await app.seedEmpty();
        requirePersistence(page);
        const d: Device = { page, context: page.context(), app };
        await connect(d, t);

        google.fault = 'scope';
        await syncNowButton(page, t).click();
        await expect(page.getByText(t('settings.sync.errors.scope.message'))).toBeVisible();
        await expect(page.getByText(t('settings.sync.errors.scope.hint'))).toBeVisible();
        await expect(page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) })).toBeVisible();
        await expect(syncNowButton(page, t)).toHaveCount(0);
        if (!isPhone) await expect(page.getByRole('link', { name: has(t('settings.sync.badge.attention')) })).toBeVisible();

        google.fault = null; // the teacher ticks the Drive box this time
        await page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) }).click();
        await expect(syncNowButton(page, t)).toBeVisible({ timeout: 20_000 });
        await expect(page.getByText(t('settings.sync.errors.scope.message'))).toHaveCount(0);
        expect(google.consents).toBe(2);
      });
    });

    test.describe('expired sign-in', () => {
      test.use({ allowedErrors: [/401/] });

      /** Drive answers 401 in the middle of use: the token is dead. */
      async function expireMidUse(d: Device, t: T, google: FakeGoogle) {
        google.fault = 'auth';
        await syncNowButton(d.page, t).click();
        await expect(status(d.page, t('settings.sync.pending.message'))).toBeVisible();
        google.fault = null;
      }

      test('mid-use 401: no prompt, no redirect; the next launch renews quietly, returns to the same URL and syncs', async ({ page, app, t, google }) => {
        await app.seedSample();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);

        await expireMidUse({ page, context: page.context(), app }, t, google);
        await expect(page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) })).toHaveCount(0); // calm: nothing to do
        await expect(page.getByRole('alert')).toHaveCount(0);
        expect([google.silents, google.consents]).toEqual([0, 1]); // used in place, never sent to Google mid-use

        const before = google.log.length;
        await page.goto('students?probe=1'); // the app is opened again: a deep link
        await expect.poll(() => google.silents).toBe(1); // renewed behind the loading screen
        await expect.poll(() => google.log.length).toBeGreaterThan(before); // and the pending changes went out
        await expect(page).toHaveURL(/students\?probe=1$/);
        await expect(student(page, 'Defne Arslan')).toBeVisible();
        expect(google.consents).toBe(1); // no interactive consent

        await expect(page.getByRole('alertdialog')).toHaveCount(0); // no Reconnect sheet either: Google had a session
        await app.go('settings');
        await expect(status(page, ago(t))).toBeVisible();
        await expect(status(page, t('settings.sync.pending.message'))).toHaveCount(0);
        await expect(page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) })).toHaveCount(0);
      });

      const prompt = (page: Page, t: T) => page.getByRole('alertdialog', { name: t('settings.sync.reconnectPrompt.title') });
      const notNow = (page: Page, t: T) => prompt(page, t).getByRole('button', { name: exact(t('settings.sync.reconnectPrompt.later')) });
      const continueWithGoogle = (page: Page, t: T) => prompt(page, t).getByRole('button', { name: exact(t('settings.sync.reconnectPrompt.confirm')) });

      for (const code of [true, 'consent_required', 'interaction_required']) {
        test(`Google refuses the silent renewal (${code === true ? 'login_required' : code}): the Reconnect sheet at launch, Not now keeps working locally, Continue resumes sync`, async ({ page, app, t, google, isPhone }) => {
          await app.seedSample();
          requirePersistence(page);
          await connect({ page, context: page.context(), app }, t);

          await expireMidUse({ page, context: page.context(), app }, t, google);
          google.refuseSilent = code;
          await page.goto('students');
          await expect.poll(() => google.silents).toBe(1); // asked quietly at launch, Google said no
          await expect(prompt(page, t)).toBeVisible(); // so the teacher is asked right away, calmly
          await expect(page.getByRole('alert')).toHaveCount(0);
          expect(google.consents).toBe(1);

          await notNow(page, t).click(); // keep working on this device
          await expect(prompt(page, t)).toHaveCount(0);
          await expect(student(page, 'Defne Arslan')).toBeVisible();
          await app.go('today');
          await app.go('students');
          await expect(prompt(page, t)).toHaveCount(0); // not again this launch
          if (isPhone) await expect(page.getByRole('link', { name: has(t('settings.sync.indicator.reconnect')) }).first()).toBeVisible(); // the indicator stays

          await app.go('settings');
          await expect(page.getByText(t('settings.sync.errors.auth.message'))).toBeVisible();
          await expect(page.getByText(t('settings.sync.errors.auth.hint'))).toBeVisible();
          await expect(page.getByRole('alert')).toHaveCount(0); // calm styling, no alarm
          expect(google.silents).toBe(1); // and Google was not asked again

          google.refuseSilent = false;
          await page.reload(); // the next launch within the hour does not retry silently, but offers once more
          await expect(continueWithGoogle(page, t)).toBeVisible();
          expect(google.silents).toBe(1);
          await continueWithGoogle(page, t).click(); // the normal sign-in
          await expect(syncNowButton(page, t)).toBeVisible({ timeout: 20_000 });
          await expect(page.getByText(t('settings.sync.errors.auth.message'))).toHaveCount(0);
          expect(google.consents).toBe(2);
          await app.go('students');
          await expect(student(page, 'Defne Arslan')).toBeVisible();
        });
      }

      test('phone: Drive needing a reconnect is visible without the sidebar (header dot, Today notice); desktop shows neither', async ({ page, app, t, google, isPhone }) => {
        await app.seedSample();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);
        await expireMidUse({ page, context: page.context(), app }, t, google);
        google.refuseSilent = true;
        await page.goto('');
        await notNow(page, t).click();

        const notice = page.getByText(t('settings.sync.notice.reconnectText'));
        const dotLink = page.getByRole('link', { name: `${t('ui.nav.settings')}, ${t('settings.sync.indicator.reconnect')}` });
        if (!isPhone) {
          await expect(notice).toHaveCount(0);
          await expect(dotLink).toBeHidden();
          await expect(page.getByRole('link', { name: has(t('settings.sync.badge.reconnect')) })).toBeVisible(); // the sidebar says it
          return;
        }
        await expect(dotLink).toBeVisible();
        await expect(notice).toBeVisible();
        await page.getByRole('button', { name: exact(t('settings.sync.notice.dismiss')) }).click();
        await expect(notice).toHaveCount(0);
        await expect(dotLink).toBeVisible(); // the dot stays
        await page.reload();
        await notNow(page, t).click();
        await expect(notice).toHaveCount(0); // dismissed for the session
        await app.go('settings');
        await page.goto(''); // a fresh page load keeps the session's dismissal too
        await notNow(page, t).click();
        await expect(notice).toHaveCount(0);

        google.refuseSilent = false;
        await page.evaluate(() => sessionStorage.removeItem('sync_notice_dismissed'));
        await page.reload();
        await notNow(page, t).click();
        await page.getByRole('button', { name: exact(t('settings.sync.notice.reconnect')) }).click(); // same path as Settings
        await expect(dotLink).toHaveCount(0, { timeout: 20_000 });
        await expect(notice).toHaveCount(0);
        expect(google.consents).toBe(2);
      });

      test('an installed app (standalone, iOS flag included) renews at launch with no prompt and no Reconnect', async ({ page, app, t, google }) => {
        await page.addInitScript(() => {
          Object.defineProperty(navigator, 'standalone', { value: true });
          const mm = window.matchMedia.bind(window);
          window.matchMedia = (q: string) => {
            const list = mm(q);
            return q.includes('display-mode: standalone') ? new Proxy(list, { get: (t, k) => (k === 'matches' ? true : typeof t[k as keyof MediaQueryList] === 'function' ? (t[k as keyof MediaQueryList] as () => void).bind(t) : t[k as keyof MediaQueryList]) }) : list;
          };
        });
        await app.seedSample();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);
        await expireMidUse({ page, context: page.context(), app }, t, google);

        await page.goto('students?probe=2');
        await expect.poll(() => google.silents).toBe(1);
        await expect(page).toHaveURL(/students\?probe=2$/);
        await expect(student(page, 'Defne Arslan')).toBeVisible();
        await expect(prompt(page, t)).toHaveCount(0);
        await app.go('settings');
        await expect(status(page, ago(t))).toBeVisible();
        await expect(page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) })).toHaveCount(0);
        expect(google.consents).toBe(1);
      });

      test('Sync now on a pending token renews on that tap', async ({ page, app, t, google }) => {
        await app.seedEmpty();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);

        await expireMidUse({ page, context: page.context(), app }, t, google);
        await syncNowButton(page, t).click();
        await expect.poll(() => google.silents).toBe(1);
        await expect(status(page, ago(t))).toBeVisible({ timeout: 20_000 });
        await expect(status(page, t('settings.sync.pending.message'))).toHaveCount(0);
      });
    });

    test.describe('Google trouble', () => {
      test.use({ allowedErrors: [/403|500|ERR_|Failed to load|NetworkError|Load failed|CORS/i] });

      test('rate limit and server errors say "try again", never "sign in again"; recovery on the next round', async ({ page, app, t, google }) => {
        await app.seedEmpty();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);

        for (const fault of ['rate', 'server'] as const) {
          google.fault = fault;
          await syncNowButton(page, t).click();
          await expect(page.getByText(t('settings.sync.errors.server.message'))).toBeVisible();
          await expect(page.getByText(t('settings.sync.errors.server.hint'))).toBeVisible();
          await expect(page.getByRole('button', { name: exact(t('settings.sync.signInAgain')) })).toHaveCount(0);
          google.fault = null;
          await syncNowButton(page, t).click();
          await expect(page.getByText(t('settings.sync.errors.server.message'))).toHaveCount(0);
          await expect(status(page, ago(t))).toBeVisible();
        }
      });

      test('offline is calm: a muted note, and it syncs again when Drive is reachable', async ({ page, app, t, google }) => {
        await app.seedEmpty();
        requirePersistence(page);
        await connect({ page, context: page.context(), app }, t);

        google.fault = 'offline';
        await syncNowButton(page, t).click();
        await expect(status(page, t('settings.sync.errors.offline.message'))).toBeVisible();
        await expect(page.getByText(t('settings.sync.errors.offline.hint'))).toBeVisible();
        await expect(page.getByRole('alert').filter({ hasText: t('settings.sync.errors.offline.message') })).toHaveCount(0); // not an alarm
        google.fault = null;
        await syncNowButton(page, t).click();
        await expect(status(page, t('settings.sync.errors.offline.message'))).toHaveCount(0);
      });
    });
  });
}
