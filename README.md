# Lessonbook

A free, open-source teaching companion for school teachers, tutoring-centre instructors and private tutors. Log a lesson in seconds after class, keep track of every student's progress, and know exactly who owes you what.

**Offline-first, no account, no backend.** Your data lives in a local SQLite database on your device. Syncing between devices is optional: sign in with your own Google Account and your data goes to a private app folder in your own Google Drive. There is no Lessonbook server and no paid developer account involved.

## What you can do

- **First-launch welcome** – pick a language, enter your name and default rate, create your character, and choose whether to connect Google Drive sync. Start empty or with sample data.
- **Characters** – a character creator for you and for every student (hair, eyes, outfit, accessories, colors…). New students get a random one; you can reroll or customize it.
- **Calendar** – agenda and week views. Schedule weekly sessions (several weekdays at once) or one-off ones; reschedule or cancel a single occurrence; end a series from a date on without touching history. Overlapping sessions are flagged, and the whole schedule exports to an `.ics` file for any calendar app.
- **Today and Up next** – today's sessions and the next one at a glance. **One tap completes a session**: it becomes a logged lesson with its earnings, and the topic is pre-filled with the next item on the syllabus.
- **Quick lesson logger** – who, duration chips, topic ("next up" suggestion), notes, homework, last-time context, homework check for the previous lesson, group attendance, rate and billable.
- **Reminders** – a reminder before class and a check-in when it ends, with **Completed** and **Cancelled** actions. They are scheduled local notifications on iOS and Android (nothing leaves the device). On desktop web they work only while Lessonbook is open in a tab. Both can be changed or turned off in Settings.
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

| Platform | How it runs | Notes |
| --- | --- | --- |
| iOS, iPadOS | Native app | Also runs on Apple Silicon Macs as the iPad app. Reminders are local notifications |
| Android | Native app | Reminders are local notifications |
| Web / PWA | Any modern browser on Windows, Linux, macOS, ChromeOS | Data is stored in the browser (OPFS); reminders only while a tab is open |

The web app has been verified only in Chromium. Safari/WebKit needs OPFS support (Safari 17 or newer) and has not been tested.

## Quick start

Requirements: [Node.js](https://nodejs.org) 22 or newer and Git. Same steps on Windows, Linux and macOS.

```bash
git clone https://github.com/dodoflix/lessonbook.git
cd lessonbook
npm install
npm run web        # opens the app in your browser, works on any OS
```

Run on a phone or tablet (native builds; these use native modules, so Expo Go is not enough):

| Target | Host OS | Command | Needs |
| --- | --- | --- | --- |
| Android | Windows, Linux, macOS | `npx expo run:android` | [Android Studio](https://developer.android.com/studio) SDK and an emulator or a USB device |
| iOS / iPadOS | macOS only | `npx expo run:ios` | Xcode. A free Apple ID (personal team) is enough to run on your own device |

Optional cloud builds with [EAS](https://docs.expo.dev/eas/): `npx eas-cli@latest build --profile preview --platform all`. Profiles `development`, `preview` and `production` are in [`eas.json`](eas.json).

Other scripts: `npm run typecheck`, `npm test`.

### Publish the web app

```bash
npm run build:web   # static site in dist/
```

`dist/` is a plain static site and works on any static host, including GitHub Pages. No special response headers are needed: the web database uses `expo-sqlite`'s asynchronous API, which does not require cross-origin isolation.

The app is a single-page app (`web.output` is `single`), so unknown paths must serve `index.html` (deep links and the Google sign-in return page `/oauth` depend on it):

- **Netlify**: [`public/_redirects`](public/_redirects) is copied into `dist/` and does it.
- **Vercel**: [`vercel.json`](vercel.json) rewrites to `index.html`.
- **Cloudflare Pages**: serves `index.html` for unknown paths when there is no `404.html`, so nothing to configure.
- **GitHub Pages**: copy `dist/index.html` to `dist/404.html` after the build. A project site lives under `/<repo>/`, so build with `EXPO_BASE_URL=/<repo>` ([`app.config.js`](app.config.js) turns it into `experiments.baseUrl`); a user/organization site or a custom domain needs no base URL. [`pages.yml`](.github/workflows/pages.yml) does all of this on every push to `main`.

`npm run build:web` also runs [`scripts/pwa.mjs`](scripts/pwa.mjs), which makes the site an installable, offline-capable PWA (details below). The hosted app is at <https://dodoflix.github.io/lessonbook/>. For Google sign-in on that host, the OAuth Web client needs the authorized JavaScript origin `https://dodoflix.github.io` and the redirect URI `https://dodoflix.github.io/lessonbook/oauth` (the redirect is always `<origin><base path>/oauth`).

### Install and offline (PWA)

The production web build can be installed (Chrome/Edge/Android: install icon or menu; iOS/iPadOS Safari: Share → Add to Home Screen) and then runs from its own window, offline. `scripts/pwa.mjs` writes `manifest.webmanifest` (id, start URL and scope are the base path, e.g. `/lessonbook/`), adds the manifest, theme-color and iOS tags to `index.html`, and generates `sw.js` with a precache list of the export: app shell, hashed JS/CSS, fonts, the `expo-sqlite` WASM and the legal pages. Icons are in [`public/icons`](public/icons), rendered from [`assets/icon.svg`](assets/icon.svg).

- Page loads try the network first (4 s), so a new deploy is picked up; offline they come from the cache, deep links included. Everything else comes from the precache. Google sign-in and Drive requests are cross-origin and never touched by the service worker.
- When a new version is ready the app shows **Update available · Reload**; nothing reloads on its own, so no unsaved edit is lost.
- The service worker is registered only in production builds, so `npm run web` is unaffected.
- Sign-in from an installed app: Chrome and Edge keep the Google redirect inside the app window and return to `/oauth`, which is inside the PWA scope. iOS standalone web apps may hand the Google page to Safari; the return to `/oauth` then lands in Safari, not in the home-screen app (its storage is separate), so on iOS connect Google in Safari.

## Try it / Testing

| Where | How |
| --- | --- |
| Web | <https://dodoflix.github.io/lessonbook/> |
| Android | Download `lessonbook-vX.Y.Z.apk` from the [latest release](https://github.com/dodoflix/lessonbook/releases/latest), open it and allow installs from unknown sources |
| iPhone / iPad, or any phone with Expo Go | Open the Expo Go link in the release notes (see [docs/releasing.md](docs/releasing.md)). Native Google sign-in does not work in Expo Go; offline use does |

Versions follow [SemVer](https://semver.org/) from [Conventional Commits](https://www.conventionalcommits.org/) (`feat:` bumps the minor version, `fix:` the patch) and are cut by merging the release PR. Details: [docs/releasing.md](docs/releasing.md).

## Sync (optional)

Without sync, everything stays on the device. To use several devices, open Settings → Sync → **Connect Google Account** (or do it during the first-launch welcome). Your data is stored in your own Google Drive's hidden `appDataFolder`, which only Lessonbook can read. Each device writes its own snapshot `lessonbook-<deviceId>.json` and merges the others, record by record, with a hybrid-logical-clock last-writer-wins rule. Backup files (Settings → Backup) work without any account.

If you build the app yourself you bring your own free Google OAuth client ID: paste it in Settings → Sync → Advanced, or build with `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`, `EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS` and `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID` (see [`.env.example`](.env.example)).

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

Expo SDK 58, React Native 0.88, expo-router, TypeScript, `expo-sqlite`.

```
src/app                  routes (expo-router)
src/db                   schema and migrations, db client, hybrid logical clock, settings, sample data
src/domain               money, dates, charges, locale-aware formatting (pure logic)
src/features/<slice>     screens and logic per feature: calendar, reminders, avatar, onboarding, capture, people, money
src/i18n                 translations (English, Turkish), t() / useT()
src/sync                 Google Drive sync: engine, merge, snapshot, backup files
src/ui                   theme, component kit, motion, celebrations
```

Details, data model and sync design: [docs/architecture.md](docs/architecture.md).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Lessonbook contributors
