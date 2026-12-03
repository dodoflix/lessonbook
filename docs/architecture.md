# Architecture

Lessonbook is a single Expo app (iOS, iPadOS, Android, web) with no server. All state is a local SQLite database; sync is a file-merge between devices.

Stack: Expo SDK 58, React Native 0.88, expo-router, TypeScript (strict), `expo-sqlite`, React Compiler.

## Layers

```
src/app        routes only (expo-router): thin screens that compose features
src/features   one folder per feature slice: screens, components, feature queries
src/ui         theme (colors, spacing, type, layout hooks) and kit (Text, Button, Sheet, ...)
src/domain     pure logic, no I/O: money, dates, charges
src/db         schema + migrations, db client + live queries, hybrid logical clock, settings, sample data
src/i18n       translations (JSON per language and namespace), `t()` / `useT()`, active-language formatting tag
src/sync       engine, merge, targets (folder, Google Drive, WebDAV)
modules/folder-bookmark   iOS security-scoped bookmarks so a picked folder stays accessible
```

Dependencies point downwards: `app` → `features` → `ui`, `domain`, `db`; `sync` uses `db` only. `domain` imports nothing from the app, which keeps money rules unit-testable.

- **Reads** use `useQuery` / `useFirst`, live queries that re-run on any data change (local write or sync merge). Every query filters `deleted = 0`.
- **Writes** go through `save` (upsert of the given columns, stamps `updated_at`), `remove` (tombstone) and `transaction` (atomic, one notification).
- **Platforms**: `expo-sqlite` uses native SQLite on iOS/Android and wa-sqlite (WASM) on web, persisted in OPFS. That requires a cross-origin-isolated page, so production hosting must send `Cross-Origin-Embedder-Policy: credentialless` and `Cross-Origin-Opener-Policy: same-origin` (see [`public/_headers`](../public/_headers), [`vercel.json`](../vercel.json)).

## Data model

Defined in [`src/db/schema.ts`](../src/db/schema.ts). Conventions: money is integer cents; rates are cents per hour; dates are local `YYYY-MM-DD`, times `HH:MM`; weekdays are ISO 1..7; join rows use deterministic ids (`<a>:<b>`).

Every synced table has `id`, `updated_at` (HLC stamp) and `deleted` (tombstone: rows are never hard-deleted).

| Table | Purpose |
| --- | --- |
| `students` | name, subject, identity color, optional rate, guardian and contact details, notes, `archived` |
| `groups` | name, subject, color, optional rate, `billing` (`group` or `per_student`), notes, `archived` |
| `group_members` | `group_id:student_id` membership |
| `lessons` | date, start time, duration, student **or** group, topic, notes, homework, homework status (set at the next lesson), `status` (`done`, `cancelled`, `no_show`), `billable`, `rate_cents` snapshot |
| `attendance` | `lesson_id:student_id` with `present`, `late`, `absent` or `excused` (group lessons) |
| `syllabus_items` | ordered topics per student or group, with `covered_on` and the covering `lesson_id` |
| `assessments` | per-student scores (`score` / `max_score`) |
| `payments` | money received by a student or group account, with method and note |
| `slots` | recurring weekly timetable slots (`weekday`, `start_time`, `duration_min`, `starts_on`, `ends_on`) |
| `settings` | synced key/value (JSON) preferences: teacher name, currency, default rate, durations |
| `meta` | **local only, never synced**: device id and other device-specific state |

Entities with an owner (`lessons`, `slots`, `syllabus_items`, `payments`) have exactly one of `student_id` / `group_id` set.

## Internationalization

English and Turkish ship in the app. Strings are JSON files in `src/i18n/locales/<lang>/<namespace>.json` (i18next v4 format), registered in `src/i18n/locales/index.ts` (`RESOURCES`, `LANGUAGES`).

- `t("namespace.key", { count, ...vars })` resolves in the active language, then English, then the key itself. Components use `useT()` so a language switch re-renders them; plain `t()` serves code outside React (exports, reports).
- The device language is detected on first launch (English if unsupported). A choice made in Settings is stored in local `meta` (per device, not synced) and restored after the database opens.
- `localeTag()` gives the BCP 47 tag (the device region is kept when it matches the language) used for all date, number and currency formatting.
- `src/i18n/__tests__/locales.test.ts` requires identical key sets in every language and that each literal `t("ns.key")` exists in English.

## Rates and charges

- **Rate resolution**: student rate → group rate → global default (`resolveRate`). Amount is `amountCents(rateCents, durationMin)`.
- **Snapshot**: the resolved rate is copied into `lessons.rate_cents` when the lesson is logged. Later rate changes never alter past lessons or balances.
- **Charges** (`src/domain/charges.ts`, `lessonCharges`):
  - `cancelled` lessons are not charged.
  - `no_show` is charged like `done` only if `billable = 1`; `billable = 0` is never charged.
  - A student lesson charges that student.
  - A group lesson with billing `group` charges the group.
  - A group lesson with billing `per_student` charges each attending student (`present` or `late`); if there are no attendance rows, every current member. Each pays `amountCents(lesson.rate_cents, duration)`.
- **Balance** per account is billed − paid; positive means the teacher is owed.

## Offline-first and sync

The local database is the source of truth and the app never waits for a network. Sync is optional and is a pure merge of record sets, so any transport that can store a file works.

Each row carries a hybrid logical clock stamp in `updated_at`: `<13-digit ms>.<4-digit base36 counter>.<deviceId>`. Stamps are fixed width, so plain string comparison orders them, and every new stamp is greater than any stamp the device has produced or received (`receive`), which tolerates small clock skew between devices. Merge is per record, last writer wins: the higher `updated_at` is kept, tombstones included.

```mermaid
flowchart LR
  subgraph A[Device A]
    DA[(SQLite)] <--> EA[Sync engine]
  end
  subgraph B[Device B]
    DB[(SQLite)] <--> EB[Sync engine]
  end
  EA <-->|"lessonbook-A.json"| T["Target: shared folder, Google Drive appDataFolder, or WebDAV"]
  EB <-->|"lessonbook-B.json"| T
```

Folder sync: every device writes only its own snapshot `lessonbook-<deviceId>.json` and reads the others', so there are no write conflicts at the file level, even on eventually-consistent cloud folders. Google Drive (OAuth with a Bring-Your-Own Client ID, or built-in IDs via `EXPO_PUBLIC_GOOGLE_CLIENT_ID_*`) and WebDAV are alternative targets. Setup details: [sync.md](sync.md).

## Migrations

- `MIGRATIONS` in `src/db/schema.ts` is **append-only**; index `i` migrates `PRAGMA user_version` `i` → `i+1`. Never edit a shipped entry.
- `openDb()` runs pending migrations on startup, each in a transaction together with the `user_version` bump.
- A schema change = new `MIGRATIONS` entry **and** an update to `COLUMNS` (which drives writes and sync snapshots). New columns need defaults so older snapshots from other devices still merge.

## Testing

- `npm run typecheck`, `npm test` (jest-expo).
- Unit tests cover pure logic only: money and charge rules, dates, merge/HLC behavior, scheduling, and translation completeness. They live in `__tests__/*.test.ts` next to the code and are deterministic.
- UI is verified by running the web build (`npm run web`) at phone and desktop widths, in light and dark.
- CI ([`.github/workflows/ci.yml`](../.github/workflows/ci.yml)) runs typecheck and tests on Ubuntu, Windows and macOS, and a web export on Ubuntu.
