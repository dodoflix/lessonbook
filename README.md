# Lessonbook

A free, open-source teaching companion for school teachers, tutoring-centre instructors and private tutors. Log a lesson in seconds after class, keep track of every student's progress, and know exactly who owes you what.

**Offline-first, no account, no backend.** Your data lives in a local SQLite database in your browser. Syncing between devices is optional: sign in with your own Google Account and your data goes to a private app folder in your own Google Drive. There is no Lessonbook server and no paid developer account involved.

## What you can do

- **First-launch welcome** – pick a language, enter your name and default rate, create your character, and choose whether to connect Google Drive sync. Start empty or with sample data.
- **Characters** – a character creator for you and for every student (hair, eyes, outfit, accessories, colors…). New students get a random one; you can reroll or customize it.
- **Calendar** – agenda and week views. Schedule weekly sessions (several weekdays at once) or one-off ones; reschedule or cancel a single occurrence; end a series from a date on without touching history. Overlapping sessions are flagged, and the whole schedule exports to an `.ics` file for any calendar app.
- **Today and Up next** – today's sessions and the next one at a glance. **One tap completes a session**: it becomes a logged lesson with its earnings, and the topic is pre-filled with the next item on the syllabus.
- **Quick lesson logger** – who, duration chips, topic ("next up" suggestion), notes, homework, last-time context, homework check for the previous lesson, group attendance, rate and billable.
- **Reminders** – a reminder before class and a check-in when it ends, with **Completed** and **Cancelled** actions. They show as an in-app banner, or a system notification when the tab is in the background; they work only while Lessonbook is open in a tab (nothing leaves the device). Both can be changed or turned off in Settings.
- **Celebrations** – a small celebration after each logged lesson, a bigger one for milestones (10, 50, 100, 250, 500, 1000 lessons) and when a syllabus is completed. Motion respects the system "reduce motion" setting.
- **Students and groups** – syllabus tracking, lesson timeline, assessment scores.
- **Rates** – a global rate, overridable per group or per student. Each lesson keeps a snapshot of the rate it was logged at, so changing a rate never rewrites history.
- **Money** – earnings by week, month and year; who owes you; payments; CSV export; printable statements.
- **Parent progress reports** – share, print or save as PDF.
- **Backup and restore** – export everything to a file and import it back (restoring merges; it never overwrites newer data).
- **Light and dark** themes with a colorful, friendly look (Baloo 2 and Nunito fonts).
- **English and Turkish** (Türkçe): the device language is picked on first launch (English if unsupported) and you can switch instantly in Settings. Dates, numbers and currencies follow the active language.
- **Keyboard shortcuts on desktop** – `N` log a lesson, `/` search students, `Esc` close, `Ctrl`/`⌘`+`Enter` save.

## Platforms

Lessonbook is a web app (PWA): any modern browser on Windows, Linux, macOS, ChromeOS, Android, iOS and iPadOS, installable to the home screen or desktop, and fully usable offline. Data is stored in the browser's origin-private file system (OPFS) through SQLite compiled to WebAssembly (`@sqlite.org/sqlite-wasm`, `opfs-sahpool` VFS: no special response headers needed). Reminders work while a Lessonbook tab is open.

Persistence was verified in Chromium and in WebKit (the `opfs-sahpool` store survived reloads). Safari needs 16.4 or newer.

One tab owns the database at a time (Web Locks): a second tab shows "Lessonbook is open in another tab" with a **Use here** button.

## Quick start

Requirements: [Node.js](https://nodejs.org) 22 or newer and Git. Same steps on Windows, Linux and macOS.

```bash
git clone https://github.com/dodoflix/lessonbook.git
cd lessonbook
npm install
npm run dev        # http://localhost:5173
```

Other scripts: `npm run typecheck`, `npm test` (Vitest), `npm run build`, `npm run build:pages` (base path `/lessonbook/`), `npm run preview`. In development, `/__kit` shows every UI component in light and dark.

### Publish the web app

```bash
npm run build   # static site in dist/ (base path from BASE_PATH, default /)
```

`dist/` is a plain static site and works on any static host, including GitHub Pages. No special response headers are needed.

The app is a single-page app, so unknown paths must serve `index.html` (deep links and the Google sign-in return page `/oauth` depend on it):

- **Vercel**: [`vercel.json`](vercel.json) rewrites to `index.html`.
- **Cloudflare Pages / Netlify**: add the usual SPA fallback (`/* /index.html 200`).
- **GitHub Pages**: copy `dist/index.html` to `dist/404.html` after the build. A project site lives under `/<repo>/`, so build with `BASE_PATH=/<repo>/` (`npm run build:pages` does it for `/lessonbook/`); a user/organization site or a custom domain needs no base path. [`pages.yml`](.github/workflows/pages.yml) does all of this on every push to `main`.

The hosted app is at <https://dodoflix.github.io/lessonbook/>. For Google sign-in on that host, the OAuth Web client needs the authorized JavaScript origin `https://dodoflix.github.io` and the redirect URI `https://dodoflix.github.io/lessonbook/oauth` (the redirect is always `<origin><base path>oauth`).

### Install and offline (PWA)

The production build can be installed (Chrome/Edge/Android: install icon or menu; iOS/iPadOS Safari: Share → Add to Home Screen) and then runs from its own window, offline. `vite-plugin-pwa` (Workbox `generateSW`) writes the manifest (id, start URL and scope are the base path) and a service worker that precaches the app shell, hashed JS/CSS, fonts, the SQLite WASM and the legal pages, with a SPA navigation fallback. Icons are in [`public/icons`](public/icons), rendered from [`assets/icon.svg`](assets/icon.svg).

- When a new version is ready the app shows **Update available · Reload**; nothing reloads on its own, so no unsaved edit is lost.
- Google sign-in and Drive requests are cross-origin and never touched by the service worker.
- Sign-in from an installed app: Chrome and Edge keep the Google redirect inside the app window and return to `/oauth`, which is inside the PWA scope. iOS standalone web apps may hand the Google page to Safari; the return to `/oauth` then lands in Safari, not in the home-screen app (its storage is separate), so on iOS connect Google in Safari.

## Try it

<https://dodoflix.github.io/lessonbook/>

Versions follow [SemVer](https://semver.org/) from [Conventional Commits](https://www.conventionalcommits.org/) (`feat:` bumps the minor version, `fix:` the patch) and are cut by merging the release PR. Details: [docs/releasing.md](docs/releasing.md).

## Sync (optional)

Without sync, everything stays on the device. To use several devices, open Settings → Sync → **Connect Google Account** (or do it during the first-launch welcome). Your data is stored in your own Google Drive's hidden `appDataFolder`, which only Lessonbook can read. Each device writes its own snapshot `lessonbook-<deviceId>.json` and merges the others, record by record, with a hybrid-logical-clock last-writer-wins rule. Backup files (Settings → Backup) work without any account.

If you build the app yourself you bring your own free Google OAuth client ID: paste it in Settings → Sync → Advanced, or build with `VITE_GOOGLE_CLIENT_ID` (see [`.env.example`](.env.example)).

How it works and the step-by-step Google setup: [docs/sync.md](docs/sync.md).

## Translations

Strings live in `src/i18n/locales/<lang>/<namespace>.json` (i18next JSON v4: nested keys, `{{var}}` placeholders, `_one` / `_other` plural suffixes), so tools like Weblate, Crowdin or i18n Ally can read them. To add a language:

1. Copy `src/i18n/locales/en/` to `src/i18n/locales/<code>/` (for example `de`) and translate the values; keep keys and `{{placeholders}}` unchanged.
2. In `src/i18n/locales/index.ts`, import the new files, add them to `RESOURCES`, and add an entry to `LANGUAGES` (`code`, native `name`, `defaultTag` such as `de-DE`).
3. Run `npm test`: it fails if a language is missing or has extra keys compared with English, or if a `t("namespace.key")` call uses a key that is not in English.

Missing keys fall back to English at runtime.

## Privacy

No analytics, no telemetry, no Lessonbook accounts and no Lessonbook server. Read the full [Privacy Policy](https://dodoflix.github.io/lessonbook/privacy/) and [Terms of Service](https://dodoflix.github.io/lessonbook/terms/) (English and Turkish; sources in [`public/`](public)). Student data never leaves your device unless you connect Google Drive sync (into your own Drive) or share an export, calendar file or report yourself, and then it goes only where you chose.

## Architecture

Vite 8, React 19 (React Compiler), TypeScript, react-router 8, plain CSS with design tokens and CSS Modules, `@sqlite.org/sqlite-wasm` in a Web Worker.

```
src/main.tsx, App.tsx    entry, gates (database, onboarding), routes
src/routes               one file per route (README.md lists owners)
src/shell                responsive shell: sidebar / bottom tabs, database gate screens
src/db                   schema and migrations, worker + db client, hybrid logical clock, settings, sample data
src/domain               money, dates, charges, locale-aware formatting (pure logic)
src/features/<slice>     logic and UI per feature: calendar, reminders, avatar, onboarding, capture, people, money
src/i18n                 translations (English, Turkish), t() / useT()
src/sync                 Google Drive sync: engine, merge, snapshot, backup files
src/ui                   tokens.css, global.css, component kit (`@/ui/kit`)
```

Details, data model and sync design: [docs/architecture.md](docs/architecture.md).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Lessonbook contributors
