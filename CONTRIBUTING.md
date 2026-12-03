# Contributing

Thanks for helping. Lessonbook is for busy teachers, so the bar is: **fewer taps, smart defaults, no bureaucratic forms.**

## Setup

```bash
npm install
npm run web          # fastest loop, any OS
```

Native: `npx expo run:android` (any OS with Android Studio), `npx expo run:ios` (macOS + Xcode). Read [docs/architecture.md](docs/architecture.md) first.

## Before you open a pull request

```bash
npm run typecheck
npm test
```

CI runs typecheck and tests on Ubuntu, Windows and macOS, plus a web export.

## Ground rules

- **Data**: money is integer cents, dates are `YYYY-MM-DD`, times `HH:MM`, weekdays ISO 1..7. Every read filters `deleted = 0`. Delete with `remove()` (tombstone), never `DELETE`.
- **Schema changes**: append a new entry to `MIGRATIONS` in `src/db/schema.ts`; never edit a shipped one. Add new synced columns to `COLUMNS` as well.
- **Writes** go through `save()` / `remove()` / `transaction()` in `src/db/db.ts` so rows get a clock stamp and live queries update.
- **UI**: reuse `src/ui/kit.tsx` and `src/ui/theme.ts`; no hard-coded colors. Animate with `src/ui/motion.tsx` and reanimated's `useReducedMotion`: with reduced motion there must be no movement. Every interactive element needs an accessibility role and label and a touch target of at least 44 px. Check light and dark, phone width and desktop width.
- **Text**: no hard-coded user-facing strings. Use `const t = useT()` in components (or the global `t()` outside React) with keys in `src/i18n/locales/en/*.json`, and add the same keys to every other language (`npm test` enforces identical key sets). Use `{{var}}` placeholders and `_one` / `_other` plurals, never string concatenation. In components format dates, times, numbers and money with `const f = useFormat()` (`src/domain/format.ts`), not by calling `localeTag()` or the raw formatters: React Compiler caches on argument identity, and `useFormat()` is what makes formatted values refresh when the language changes. Adding a language: see [README](README.md#translations).
- **Tests** for real logic only (money, charges, merge, calendar occurrences, reminder planning): deterministic, in `__tests__/*.test.ts` next to the code.
- **Expo**: APIs change between SDKs; check the [versioned docs](https://docs.expo.dev/versions/v58.0.0/). Add packages with `npx expo install <package>`.
- No analytics, trackers or required backend services.

By contributing you agree your work is released under the [MIT license](LICENSE).
