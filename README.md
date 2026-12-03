# Lessonbook

A free, open-source teaching companion for school teachers, tutoring-centre instructors and private tutors. Log a lesson in seconds after class, keep track of every student's progress, and know exactly who owes you what.

**Offline-first, no account, no backend.** Your data lives in a local SQLite database on your device. Syncing between devices is optional and needs no paid developer account and no server of ours.

## What you can do

- **Today** – your weekly timetable as a day view; log a lesson with one tap.
- **Quick lesson logger** – who, duration chips, topic (with a "next up" suggestion from the syllabus), notes, homework, last-time context, homework check for the previous lesson, group attendance, rate and billable.
- **Students and groups** – syllabus tracking, lesson timeline, assessment scores.
- **Rates** – a global rate, overridable per group or per student. Each lesson keeps a snapshot of the rate it was logged at, so changing a rate never rewrites history.
- **Money** – earnings by week, month and year; who owes you; payments; CSV export; printable statements.
- **Parent progress reports** – share, print or save as PDF.
- **Backup and restore** – export everything to a file and import it back.
- **Sample data** – try the whole app with a realistic tutor's month.
- **Light and dark** themes.
- **English and Turkish** (Türkçe): the device language is picked on first launch (English if unsupported) and you can switch instantly in Settings. Dates, numbers and currencies follow the active language.
- **Keyboard shortcuts on desktop** – `N` log a lesson, `/` search, `Esc` close, `Ctrl`/`⌘`+`Enter` save.

## Platforms

| Platform | How it runs | Notes |
| --- | --- | --- |
| iOS, iPadOS | Native app | Also runs on Apple Silicon Macs as the iPad app |
| Android | Native app | |
| Web / PWA | Any modern browser on Windows, Linux, macOS, ChromeOS | Data stored in the browser (OPFS); Chromium browsers can sync to a folder |

## Quick start

Requirements: [Node.js](https://nodejs.org) 22 or newer and Git. Same steps on Windows, Linux and macOS.

```bash
git clone <this repository>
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

`dist/` can be deployed to any static host, **but the host must send two headers**, because the web SQLite database (wa-sqlite WASM on OPFS) needs a cross-origin-isolated page:

```
Cross-Origin-Embedder-Policy: credentialless
Cross-Origin-Opener-Policy: same-origin
```

[`public/_headers`](public/_headers) (Netlify, Cloudflare Pages) and [`vercel.json`](vercel.json) already contain them and are picked up automatically. GitHub Pages cannot set custom headers; use another host, or add a service-worker shim such as [coi-serviceworker](https://github.com/gzuidhof/coi-serviceworker).

## Sync (optional)

Without sync, everything stays on the device. To use several devices, pick one:

1. **Folder sync** – choose any folder that something else already syncs (iCloud Drive, Google Drive, OneDrive, Dropbox, Syncthing…). Each device writes its own snapshot `lessonbook-<deviceId>.json` and merges the others, record by record, with a hybrid-logical-clock last-writer-wins rule.
2. **Google Drive** – the app's private `appDataFolder`, via OAuth with your own Client ID (Bring-Your-Own, entered in Settings). A build can ship built-in IDs through `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`, `EXPO_PUBLIC_GOOGLE_CLIENT_ID_IOS` and `EXPO_PUBLIC_GOOGLE_CLIENT_ID_ANDROID` (see [`.env.example`](.env.example)).
3. **WebDAV** – Nextcloud and compatible servers.

Setup steps, including the OAuth walkthrough: [docs/sync.md](docs/sync.md).

## Translations

Strings live in `src/i18n/locales/<lang>/<namespace>.json` (i18next JSON v4: nested keys, `{{var}}` placeholders, `_one` / `_other` plural suffixes), so tools like Weblate, Crowdin or i18n Ally can read them. To add a language:

1. Copy `src/i18n/locales/en/` to `src/i18n/locales/<code>/` (for example `de`) and translate the values; keep keys and `{{placeholders}}` unchanged.
2. In `src/i18n/locales/index.ts`, import the new files, add them to `RESOURCES`, and add an entry to `LANGUAGES` (`code`, native `name`, `defaultTag` such as `de-DE`).
3. Run `npm test`: it fails if a language is missing or has extra keys compared with English, or if a `t("namespace.key")` call uses a key that is not in English.

Missing keys fall back to English at runtime.

## Privacy

No analytics, no telemetry, no accounts and no Lessonbook server. Student data never leaves your device unless you turn on a sync target or share an export or report yourself, and then it goes only where you chose.

## Architecture

Expo SDK 58, React Native 0.88, expo-router, TypeScript, `expo-sqlite`.

```
src/app               routes (expo-router)
src/db                schema and migrations, db client, hybrid logical clock, settings, sample data
src/domain            money, dates, charges (pure logic)
src/features/<slice>  screens and components per feature
src/i18n            translations (English, Turkish), t() / useT()
src/sync              engine, merge, targets
src/ui                theme and component kit
modules/folder-bookmark   iOS security-scoped bookmarks for folder sync
```

Details, data model and sync design: [docs/architecture.md](docs/architecture.md).

## Contributing

Bug reports, ideas and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE) © 2026 Lessonbook contributors
