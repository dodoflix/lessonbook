# Architecture

Lessonbook is a single web app (a PWA hosted on GitHub Pages) with no server. All state is a local SQLite database; sync is a file-merge between devices.

Stack: Vite 8, React 19 with React Compiler, TypeScript (strict), react-router 8, plain CSS (design tokens + CSS Modules), `@sqlite.org/sqlite-wasm`, Vitest.

## Layers

```
src/main.tsx, App.tsx  entry, gates (database, onboarding), routes
src/routes     one component per route (thin: compose features; src/routes/README.md is the route table); src/shell = responsive shell and database gates
src/features   one folder per feature: calendar, reminders, avatar, onboarding, capture, people, money
src/ui         tokens.css, global.css, kit (Text, Button, Sheet, ...) with a CSS Module per component, motion, celebrations
src/domain     pure logic, no I/O: money, dates, charges, locale-aware formatting hook
src/db         schema + migrations, db client + live queries, hybrid logical clock, settings, sample data
src/i18n       translations (JSON per language and namespace), `t()` / `useT()`
src/sync       Google Drive sync: engine, merge, snapshot, Drive client, backup files
```

Dependencies point downwards: `app` → `features` → `ui`, `domain`, `db`; `sync` uses `db` only. Pure logic (money and charge rules, occurrence expansion, series planning, reminder planning, `.ics` generation, avatar spec) sits in plain modules next to its feature and is unit-tested without React.

- **Reads** use `useQuery` / `useFirst`, live queries that re-run on any data change (local write or sync merge). Every query filters `deleted = 0`.
- **Writes** go through `save` (upsert of the given columns, stamps `updated_at`), `remove` (tombstone) and `transaction` (atomic, one notification).
- **Storage**: SQLite (WASM) runs in a dedicated Web Worker (`src/db/db.worker.ts`) on the `opfs-sahpool` VFS, which needs no cross-origin isolation, so any static host works without special headers. `src/db/db.ts` is the main-thread API (typed request/response messages to the worker; `exec`, `run`, `all`, `first`, atomic `batch`). One tab owns the database through the Web Locks API; another tab shows an "open in another tab" screen with *Use here* (`useDbStatus()`, `claimDb()`). If OPFS is unavailable the worker falls back to an in-memory database and the shell shows a one-line warning. Verified in Chromium and WebKit; Safari needs 16.4+. Hosting notes: [deploying.md](deploying.md).
- **Device-local state** lives in the `meta` table (never synced): device id, language, `onboarded`, reminder preferences, sync bookkeeping and tokens.

## Data model

Defined in [`src/db/schema.ts`](../src/db/schema.ts). Conventions: money is integer cents; rates are cents per hour; dates are local `YYYY-MM-DD`, times `HH:MM`; weekdays are ISO 1..7; join rows use deterministic ids (`<a>:<b>`).

Every synced table has `id`, `updated_at` (HLC stamp) and `deleted` (tombstone: rows are never hard-deleted).

| Table | Purpose |
| --- | --- |
| `students` | name, subject, identity color, optional rate, guardian and contact details, notes, `archived`, `avatar` (character JSON, null = derived from the student id) |
| `groups` | name, subject, color, optional rate, `billing` (`group` or `per_student`), notes, `archived` |
| `group_members` | `group_id:student_id` membership |
| `lessons` | date, start time, duration, student **or** group, topic, notes, homework, homework status (set at the next lesson), `status` (`done`, `cancelled`, `no_show`), `billable`, `rate_cents` snapshot, `event_key` (the calendar occurrence this lesson completed, null if unscheduled) |
| `attendance` | `lesson_id:student_id` with `present`, `late`, `absent` or `excused` (group lessons) |
| `syllabus_items` | ordered topics per student or group, with `covered_on` and the covering `lesson_id` |
| `assessments` | per-student scores (`score` / `max_score`) |
| `payments` | money received by a student or group account, with method and note |
| `slots` | recurring weekly timetable series (`weekday`, `start_time`, `duration_min`, `starts_on`, `ends_on`); one row per weekday |
| `events` | calendar entries that are not plain slot expansion: one-off sessions and per-occurrence overrides (see below) |
| `settings` | synced key/value (JSON) preferences: teacher name and character (`teacherAvatar`), currency, default rate, durations |
| `meta` | **local only, never synced** (see above) |

Entities with an owner (`lessons`, `slots`, `events`, `syllabus_items`, `payments`) have exactly one of `student_id` / `group_id` set.

## Calendar: occurrence engine

`src/features/calendar/occurrences.ts` turns `slots`, `events` and `lessons` into the concrete sessions of a date range. Nothing is stored per occurrence; sessions are computed.

- A **slot** yields a session on every date with its weekday inside `starts_on`…`ends_on`. The occurrence **key** is `<slotId>:<original date>`.
- An **override** is an `events` row with `slot_id` set and id = `<slotId>:<original date>` (deterministic, so two devices editing the same occurrence converge on one row). It replaces that generated session: at its own date/time (reschedule) or hidden with status `cancelled`. It is valid only while the original date is inside the slot's window, so ending a series also retires its future overrides.
- A **one-off** is an `events` row with `slot_id` null and a random id; its key is its id.
- A **lesson completes** a session when `lessons.event_key` equals the key. Lessons logged without a key (quick log, imported or sample history) complete an unlinked session of the same owner and date.
- **Editing a series** (`series.ts`) never rewrites history: "this and following" ends the old slots the day before (`ends_on`), drops slots that never took effect, and creates fresh slots from that date. Deletes are tombstones like everywhere else.
- Also derived from the same data: conflict detection (overlapping scheduled sessions on a date), the Up next session (in progress, else the latest awaiting check-in, else the next upcoming), and the `.ics` export (`ics.ts`; floating local times, a series becomes one `VEVENT` with `RRULE`, cancelled or moved occurrences become `EXDATE`s).
- One-tap complete creates a lesson with `event_key` set, the resolved rate snapshot, and the topic pre-filled from the next uncovered syllabus item.

## Reminders

`src/features/reminders/plan.ts` is a pure planner: from the next 7 days of occurrences and the preferences it produces the notifications to hold: a reminder `before` minutes ahead (0 = off; default 10) and, if enabled, a check-in when the session ends. Cancelled and already-logged sessions get none; past fire times are dropped; at most 60 are kept. Ids are deterministic (`<kind>:<occurrence key>`) and each carries a `sig`, so the scheduler only touches what changed.

`scheduler.ts` reconciles the plan with the platform backend (debounced; on start, foreground, data change, and every 6 hours since the window is short). Browsers cannot schedule notifications without a server, so the backend (`platform.ts`) keeps timers that live as long as the tab and shows an in-app banner when focused or a system notification otherwise. Every notification carries the data needed to act on it (`respond.ts`: open the logger for that occurrence, or cancel it). Preferences are device-local (`meta`).

## Characters (avatars)

A character is an `AvatarSpec`: one integer index per layer (background and pattern, skin, face, hair and hair color, eyes/mouth expression, glasses, outfit and color, accessory and color), with the option counts in `spec.ts` and the matching vector parts in `parts.tsx`, rendered as plain SVG by `Character.tsx` (a test checks the tables agree). It is stored as compact JSON in `students.avatar` or in the `teacherAvatar` setting. `parseAvatar` always returns a valid spec (invalid fields fall back to 0). With no stored value, `avatarFromSeed(id)` derives a deterministic character, so everybody has one on every device without writing anything; new students and the first-launch teacher start with `randomAvatar()`.

## Onboarding

The root layout gates the app with `Stack.Protected`: the workspace routes are available when `onboarded` is true, the welcome flow otherwise. `onboarded` is a device-local `meta` flag (`features/onboarding/state.ts`), so each new device sees the welcome once. Steps: language, profile (name, rate, currency, character), sync choice, finish (start empty or with sample data). The current step is kept in `meta`, because web Google sign-in is a full-page redirect that must resume where it left off.

## Rates and charges

- **Billing unit** (`Settings.billingUnit`): `hour` rates are per hour and lessons are logged by duration; `lesson` rates are per lesson, the teacher sets `lessonMinutes` once and logs by lesson count (1 · 2 · 3 · other; duration = count × `lessonMinutes`). Student/group rates are in the active unit.
- **Rate resolution**: student rate → group rate → global default (`resolveRate`).
- **Snapshot**: the resolved rate and, for lesson billing, `lessons.lesson_count` are copied into the lesson when it is logged. Later rate or unit changes never alter past lessons or balances; an hourly lesson (`lesson_count` null) stays hourly.
- **Amount** (`lessonAmountCents`): `rate_cents × lesson_count`, or `amountCents(rate_cents, duration_min)` when `lesson_count` is null.
- **Charges** (`src/domain/charges.ts`, `lessonCharges`):
  - `cancelled` lessons are not charged.
  - `no_show` is charged like `done` only if `billable = 1`; `billable = 0` is never charged.
  - A student lesson charges that student.
  - A group lesson with billing `group` charges the group.
  - A group lesson with billing `per_student` charges each attending student (`present` or `late`); if there are no attendance rows, every current member. Each pays the full lesson amount.
- **Balance** per account is billed − paid; positive means the teacher is owed.
- **Payday mode** (`Settings.payMode = 'payday'`, `paydayDay`, 31 = last day): one payer pays everything monthly, so per-account balances and "who owes you" are hidden. A pay period is (previous payday, payday] (`src/domain/payday.ts`). On app start, foreground and settings change `settlePaydays()` (`features/money/payday.ts`) records each payday after `paydaySince` (set when the mode starts to the start of the latest completed period, so only that one period is back-filled; at most 12 are ever settled) as a payment with no payer account, id `payday:<YYYY-MM-DD>` (deterministic: devices never duplicate it, and an undone/tombstoned payday is never recorded again). The row is **auto** (`method = 'payday_auto'`, `amount_cents = 0`, meaningless): the ledger (`features/money/balance.ts`) replaces its amount with the live sum of that period's charges (`resolvePaydays`), starting after the latest earlier payday row so a changed payday day never counts a lesson twice. Lessons that sync or are logged late are therefore counted, and no device freezes a too-low total. Saving the payment sheet on a payday confirms it: `method = 'payday'` with the typed fixed amount. Payer-less payments belong to no account: per-account balances and statements ignore them, the payments CSV names them "Payday".
- **One billing engine**: every amount shown or stored comes from `lessonCharges` (log-sheet preview, Today's week total via `weekSummary`, Earnings via `summarize`).

## Offline-first and sync

The local database is the source of truth and the app never waits for a network. Sync is optional, Google Drive only, and is a pure merge of record sets: each device writes its own snapshot file into the user's private Drive `appDataFolder` and merges the others'.

Each row carries a hybrid logical clock stamp in `updated_at`: `<13-digit ms>.<4-digit base36 counter>.<deviceId>`. Stamps are fixed width, so plain string comparison orders them, and every new stamp is greater than any stamp the device has produced or received (`receive`), which tolerates small clock skew between devices. Merge is per record, last writer wins: the higher `updated_at` is kept, tombstones included.

```mermaid
flowchart LR
  subgraph A[Device A]
    DA[(SQLite)] <--> EA[Sync engine]
  end
  subgraph B[Device B]
    DB[(SQLite)] <--> EB[Sync engine]
  end
  EA <-->|"lessonbook-A.json"| T[("Google Drive appDataFolder")]
  EB <-->|"lessonbook-B.json"| T
```

Every device writes only its own `lessonbook-<deviceId>.json` and reads the others', so there are no write conflicts at the file level. Sign-in is OAuth with a built-in client ID (`VITE_GOOGLE_CLIENT_ID`) or one the user pastes in Settings. Details, setup and limitations: [sync.md](sync.md). Backup files (`src/sync/backup.ts`) reuse the snapshot format and merge on restore.

## Internationalization

English and Turkish ship in the app. Strings are JSON files in `src/i18n/locales/<lang>/<namespace>.json` (i18next v4 format), registered in `src/i18n/locales/index.ts` (`RESOURCES`, `LANGUAGES`).

- `t("namespace.key", { count, ...vars })` resolves in the active language, then English, then the key itself. Components use `useT()` so a language switch re-renders them; plain `t()` serves code outside React (exports, reports, notification text).
- The device language is detected on first launch (English if unsupported). A choice made in Settings or onboarding is stored in local `meta` (per device, not synced) and restored after the database opens.
- **Formatting in components goes through `useFormat()`** (`src/domain/format.ts`: money, duration, date, month, time, relative day, weekday), not `localeTag()` or the raw formatters. React Compiler memoizes on argument identity, and `useFormat()` returns a different object per language, so cached formatted values refresh the moment the language changes. Outside React the plain functions in `dates.ts` / `money.ts` read the active locale (`localeTag()`, which keeps the device region when it matches the language).
- `src/i18n/__tests__/locales.test.ts` requires identical key sets in every language and that each literal `t("ns.key")` exists in English.

## Design system and motion

`src/ui/tokens.css` holds the tokens (CSS custom properties, light/dark through `light-dark()`): a cream (light) and charcoal (dark) base, an accent that follows the active section (`data-section` on an ancestor), a hue per app section (Today, Calendar, Students, Earnings, Settings), identity colors for students and groups, layered shadows, and the type scale (Baloo 2 for headings, Nunito for text; both cover Turkish). Components use the variables, never hard-coded colors, and come from `@/ui/kit`.

`src/ui/motion.tsx` is the motion system: short (about 150-300 ms) CSS ease-out animations that never block input, press feedback through `:active` transforms. `src/ui/celebrate.tsx` shows a non-modal toast with a sparkle burst after a logged lesson; milestones (10, 50, 100, 250, 500, 1000 lessons) and a completed syllabus get a bigger one. All motion honors `prefers-reduced-motion`: no movement, only opacity or instant changes.

## Migrations

- `MIGRATIONS` in `src/db/schema.ts` is **append-only**; index `i` migrates `PRAGMA user_version` `i` → `i+1`. Never edit a shipped entry.
- `openDb()` runs pending migrations on startup, each in a transaction together with the `user_version` bump.
- A schema change = new `MIGRATIONS` entry **and** an update to `COLUMNS` (which drives writes and sync snapshots). New columns need defaults so older snapshots from other devices still merge.

## Testing

- `npm run typecheck`, `npm test` (Vitest).
- Unit tests cover pure logic only: money and charge rules, dates, merge/HLC behavior, occurrence expansion, series planning, reminder planning, `.ics` output, avatar specs, milestones and translation completeness. They live in `__tests__/*.test.ts` next to the code and are deterministic.
- UI is verified by running the web build (`npm run dev`, `/__kit`) at phone and desktop widths, in light and dark.
- CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs typecheck, tests and a production build on Ubuntu.
