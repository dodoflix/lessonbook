This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md

## Lessonbook conventions

Overview: `README.md`, design: `docs/architecture.md`, sync: `docs/sync.md`.

- Offline-first, zero backend, no accounts, no telemetry. All data is local SQLite (`src/db`).
- Data: money = integer cents, dates `YYYY-MM-DD`, times `HH:MM`, weekdays ISO 1..7. Every read filters `deleted = 0`. Write with `save` / `remove` / `transaction` (never raw `DELETE`).
- Schema changes: append to `MIGRATIONS` in `src/db/schema.ts` (never edit shipped entries) and update `COLUMNS`.
- A lesson stores a `rate_cents` snapshot; charge rules live in `src/domain/charges.ts`.
- UI: reuse `src/ui/kit.tsx` and `src/ui/theme.ts`; no hard-coded colors, 44px touch targets, accessibility role/label on interactive elements, check light/dark and phone/desktop widths.
- Tests only for real logic, in `__tests__/*.test.ts` next to the code. Before finishing: `npm run typecheck && npm test`.
- Web: any static host works (no COOP/COEP needed; only the async expo-sqlite API is used, so never use the synchronous one). SPA fallback to `index.html` is required (see README).
- Sync is Google Drive only (`src/sync`, `docs/sync.md`); don't add other targets without discussion.
- Calendar sessions are computed, not stored: `slots` + `events` (overrides/one-offs) expand in `src/features/calendar/occurrences.ts`; a lesson completes a session through `lessons.event_key`.
- User-facing text goes through `t()` / `useT()` (`src/i18n`); add every key to all languages in `src/i18n/locales/`; in components format dates/times/numbers/money with `useFormat()` (never `localeTag()` directly, React Compiler would cache stale strings), translate with `useT()`.
- Motion goes through `src/ui/motion.tsx` and must honor reduced motion (`useReducedMotion`).
