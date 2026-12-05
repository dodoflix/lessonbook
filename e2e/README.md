# End-to-end tests (Playwright)

Run against the **production build under `/lessonbook/`**, served by `scripts/serve-dist.mjs` (SPA fallback, wasm/webmanifest MIME, no HTTP cache).

```bash
npm run build:e2e                          # vite build → dist-e2e (fake VITE_GOOGLE_CLIENT_ID), ~3 s
npx playwright test                        # all projects
npx playwright test calendar --project=chromium-phone
npm run test:e2e                           # build + run
npm run test:e2e:touch                     # build + the six touch projects (ios/android/ipad, portrait/landscape)
npm run test:e2e:scroll                    # build + desktop scrolling on chromium, firefox and webkit
npx playwright show-report
```

Several agents share one checkout: give yourself a private build dir and port (`E2E_DIST=.e2e/me/dist E2E_PORT=4811`) and output dir (`--output=.e2e/me/out`); if `/tmp` is a RAM-backed tmpfs, point `TMPDIR` at a disk directory too (WebKit contexts create their profiles there), otherwise concurrent builds/servers/`test-results` clobber each other. Rebuild after every source change (the suite never sees `src/` directly). `E2E_PORT` (default 4799) and `E2E_DIST` (default `dist-e2e`) select the server port and build dir; `npm run build:e2e` honours `E2E_DIST` too. Use `env -u CI` locally if `CI` is set in your shell (it enables retries/github reporter).

## WebKit and OPFS

The app stores data with `opfs-sahpool` (dedicated worker, `src/db/db.worker.ts`). Probed inside a worker on the served `http://localhost` build (headless, Playwright 1.65 WebKit, Linux WPE MiniBrowser):

| Context | `getDirectory` / `createSyncAccessHandle` exist | `await navigator.storage.getDirectory()` | `createSyncAccessHandle()` | app |
| --- | --- | --- | --- | --- |
| Chromium `browser.newContext()` or persistent | yes | ok | ok | OPFS |
| WebKit `browser.newContext()` (ephemeral, **non-persistent data store**) | yes | **`UnknownError: The operation failed for an unknown transient reason (e.g. out of memory).`** | n/a | in memory (`opfs-sahpool unavailable 0..7` with that error, then the warning below) |
| WebKit `launchPersistentContext(userDataDir)` | yes | ok | ok (also `readwrite-unsafe`) | OPFS, survives reloads |

So it is **not an app bug** (same build, same worker, same origin; only the context type differs) and the secure-context/http-localhost, worker type and directory name are irrelevant. Playwright's ephemeral WebKit context uses a non-persistent website data store, which cannot hand out OPFS directories (a real Safari Private Browsing window may behave the same: not verified). `fixtures.ts` therefore opens every WebKit context (`context` and `newDevice`) with `launchPersistentContext` in a temp dir that is deleted on close, so the persistence tests run on WebKit instead of skipping. Cost: one extra browser process per WebKit context.

What a user sees when the app does fall back to memory (Safari Private Browsing, blocked storage): a persistent line above the content, `ui.memory`: *"Not saved on this device: changes are lost when you close this tab"* (Turkish: *"Bu cihaza kaydedilmiyor: bu sekmeyi kapatınca değişiklikler kaybolur"*), shown by `Shell.tsx` on every screen; `memory.spec.ts` covers it by stripping `getDirectory` from the worker. The attempts are also logged as `console.warn('opfs-sahpool unavailable', n, error)`.

## Projects

| Project | Viewport | Notes |
| --- | --- | --- |
| `chromium-phone` | 390×844, touch, mobile | bottom tab bar, agenda calendar, list-only students |
| `chromium-desktop` | 1280×800 | sidebar, week grid, students split view |
| `firefox-desktop` | 1280×800 | |
| `webkit-phone` / `webkit-desktop` | 390×844 / 1280×800 | contexts are **persistent** (see "WebKit and OPFS"): a plain WebKit context has no OPFS |
| `ios-touch` | `devices['iPhone 15']` (WebKit) | real touch, **animations on**; runs `touch/*.spec.ts` |
| `android-touch` | `devices['Pixel 7']` (Chromium) | as above; also CDP swipes and safe-area emulation |
| `ios-landscape` | 932×430, iPhone 15 | `touch/layout.spec.ts` + `touch/shell.spec.ts` |
| `android-landscape` | `devices['Pixel 7 landscape']` | as above |
| `ipad-touch` / `ipad-landscape` | `devices['iPad Pro 11']` (834×1194) / landscape (WebKit) | `touch/sheets.spec.ts` + `touch/layout.spec.ts`: centred dialogs on a touch tablet, iOS keyboard emulated via `installKeyboard` / `setKeyboard` (`touch.ts`) |
| `scroll-desktop-chromium` / `-firefox` / `-webkit` | 1280×800 (the spec sets its own sizes) | runs `scroll.spec.ts` only |

The functional projects (first five) ignore `touch/**` and `scroll.spec.ts`; each of the new projects runs only its own specs (`testMatch` in `playwright.config.ts`). CI runs every project as its own matrix job; `pages.yml` deploys only after the CI workflow succeeded on `main`.

Defaults for every test: `en-US`, `Europe/Istanbul`, light, **reduced motion** (touch projects: `no-preference`, because double-tap and tap-through bugs only exist while sheets animate), service workers **blocked** (so `page.route` can mock Google; `pwa.spec.ts` opts in), a fresh browser context (fresh OPFS database; on WebKit a persistent context in a throw-away user-data dir), and `Date` frozen at **Fri 2026-12-04 10:00 +03:00** (`now` option; timers stay real). Override per spec with `test.use({ locale: 'tr-TR' })`, `colorScheme: 'dark'`, `timezoneId`, `now`.

Local WebKit on a distro without Ubuntu's libs needs `libicu74`/`libxml2` copied into `~/.cache/ms-playwright/webkit-*/minibrowser-wpe/sys/lib` (CI uses `playwright install --with-deps`).

## Writing a spec

```ts
import { exact, has } from './app';
import { expect, test } from './fixtures';        // always import test/expect from here, not @playwright/test

test.beforeEach(async ({ app }) => { await app.seedSample(); });

test('…', async ({ page, app, t, lang, isPhone, google, newDevice }) => { … });
```

Fixtures (`fixtures.ts`)

| Fixture | |
| --- | --- |
| `app` | `App` helper (`app.ts`), see below |
| `t(key, vars)` | translate with the **app's own locale JSON** in the test language (plurals, `{{vars}}`); fails loudly on a missing key. Assert visible text through it, never hard-code copy |
| `lang` (`'en' \| 'tr'`), `isPhone` | derived from `locale` / viewport |
| `google` | mocked Google account installed on the context (see Sync) |
| `newDevice()` | second browser context with the same options, same `google` (= another device); closed automatically |
| `allowedErrors` | option: regexes of console errors expected in this test (e.g. `/403/` for a mocked scope error) |
| `isMemory(page)` / `requirePersistence(page)` | after `app.ready()`: did the app fall back to the in-memory DB? `requirePersistence` skips tests that need a reload / OAuth redirect to keep data (Chromium and, via persistent contexts, WebKit persist; see "WebKit and OPFS") |

**Automatic gates:** every test fails on any `console.error` or uncaught error/unhandled rejection in any page of the context. Layout shifts are recorded from page start in every page.

`App` (`app.ts`): `restore(seed)`, `seedBulk()`, `open(path)`, `ready()` (DB open, no `aria-busy`), `tab('today'|'calendar'|'students'|'money'|'settings')` / `go(tab)` (works for sidebar, bottom bar and the phone Settings gear), `sheet` (outermost open `<dialog>`), `dialogs` (all, incl. pickers), `expectShell()`, `seedSample()` / `seedEmpty()` (walk onboarding through the UI: local-only, skip optional steps, "Try sample data" / "Start teaching"). Sample data is relative to today, so with the frozen clock it is deterministic (e.g. Today: Noah Johnson 17:00, Up next).

Helpers
- `flows.ts`: `openLog`, `closeSheet` (Esc, waits for exit), `saveSheet`, `pickOwner`, `quickLog`, `lessonRow`, `confirmDeletion` (the kit `confirm()` dialog, `role=alertdialog`, **or** an in-sheet confirm).
- `ui.ts`: `choose(page, label, option, search?, within?)` (kit `Select`), `pickRadio` (segmented/radio tiles: click through the native radio), `expectOn` (pressed/checked).
- `format.ts`: independent `money/date/time/weekday/month/addDays/esc` for expected strings.
- `app.ts`: `has(s)` (case-insensitive substring) / `exact(s)` regexes for accessible names.
- `snapshot.ts`: `snapshot(seed)` / `snapshotJson` build sync/backup files (any tables + settings), `TEACHER` = a small Turkish-named account. `integritySeed(lang)` + `FIGURES` = the hand-computed account behind `data-integrity.spec.ts` (block lessons, per-student and whole-group billing, a no-show, an archived student, a moved and a cancelled session…); its comment shows the arithmetic, and `src/features/money/__tests__/integrityFixture.test.ts` checks the figures against the engine, so change both together.
- `quality.ts`: `expectNoOverflow`, `expectAccessible` (axe, serious/critical only), `expectQuality` (both), `expectStable(page, action)` (layout shift < 0.02; Chromium only, counts shifts right after input too), `shiftTotal`.

- `touch.ts` (touch projects): `tap(loc)` / `tapAt(page, point, loc)` assert via `elementFromPoint` that the touch lands on the target, never `force`; `tapChoice(radio)` (label tile); `doubleTapAt(page, point, gapMs)`; `drag(page, from, to)` (CDP touch swipe, Chromium only, returns `false` elsewhere); `tapLog`, `tapClose`, `route(page)`, `hasSidebar(page)`, `tabBar(page)`, `isTextEntryFocused(page)` (keyboard raised?), `installKeyboard(page)` + `setKeyboard(page, kb, top)` (iOS keyboard: shrinks/pans `visualViewport` only; a Playwright viewport resize is the Android behaviour), `expectTargetSize` (axe `wcag22aa`).
- `quality.ts` `expectControls(page, label, { scope, minSize, minFont })`: scrolls every control into view and checks it can be hit, is >= `minSize` px (44 on touch) and text inputs are >= `minFont` (16, else iOS zooms). Used by the touch layout sweep and the desktop hit sweep.
- `scroll.ts` (desktop scrolling): `expectScrollable(page, region)` (the wheel moves only that region, down to its last child, document `scrollTop` 0 and not overflowing), `expectKeyboardScroll(page, region, label, { click })` (`click: false` = PageDown right after navigating, no click), `expectShellStill`, `expectDocumentStill`, `wheelAt`, `scrollState`. Use `toBeInViewport()`, not `toBeVisible()`, for toolbars: a toolbar can be "visible" and scrolled out of the window.
- `app.seedBulk()` = sample data + `bulkSeed()` (`snapshot.ts`): 60 students (`bs-N`), 8 groups (`bg-N`), 180 lessons (`bs-0` has 60 + its share), 40 payments, restored through Settings. `app.restore(seed)` merges any seed.

Tips: scope locators to `app.sheet` inside dialogs (the page behind is inert but still matches `page.getByRole`); `getByRole` ignores hidden elements; kit radios are visually covered, use `pickRadio`; number fields are `spinbutton`, so prefer `getByLabel(label, { exact: true })`.

## Fake Google (`google.ts`)

`google` fixture = `FakeGoogle`: `accounts.google.com` consent → instant redirect to `/lessonbook/oauth#access_token=…&state=<echo>`; userinfo (`google.email`), revoke; Drive `appDataFolder` (list/read/create/update/delete) over `context.route` with CORS. State is in the Node object so two contexts share one Drive.

```ts
google.put('lessonbook-other.json', snapshotJson(TEACHER));   // another device's file
google.fault = 'scope' | 'auth' | 'rate' | 'server' | 'offline' | null;   // 403 insufficient scope, 401, 403 rate limit, 500, network failure
google.files / google.byName('lessonbook-') / google.snapshots() / google.log / google.consents
const { page: p2 } = await newDevice();                          // device two
```
Sign-in is a full-page redirect: call `requirePersistence(page)` first (in-memory DBs lose the token).

## Ownership

| File | Owner |
| --- | --- |
| `today-log.spec.ts` | VToday |
| `calendar.spec.ts` | VCalendar |
| `people.spec.ts` | VPeople |
| `money.spec.ts` | VMoney |
| `settings.spec.ts`, `sync.spec.ts` | VSettings |
| `touch/*.spec.ts`, `scroll.spec.ts`, `touch.ts`, `scroll.ts` | S5 Regression |
| infra (`fixtures`, `app`, `flows`, `ui`, `google`, `snapshot`, `quality`, `format`, `i18n`), `onboarding`, `pwa`, `lock`, `memory`, `quality`/`shortcuts` gates, CI | VE2E |

`today-log.spec.ts`, `calendar.spec.ts` and `people.spec.ts` already exist (written by VE2E before the hand-off: today-log and calendar green on all five projects; people green except the avatar-creator test on WebKit); owners extend them. Prefer extending the shared helpers over copying selectors.
