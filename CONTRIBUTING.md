# Contributing

Thanks for helping. Lessonbook is for busy teachers, so the bar is: **fewer taps, smart defaults, no bureaucratic forms.**

## Setup

```bash
npm install
npm run dev          # http://localhost:5173; /__kit shows every UI component
```

Read [docs/architecture.md](docs/architecture.md) first.

## Before you open a pull request

```bash
npm run typecheck
npm test
```

CI runs typecheck, tests and a production build.

## Ground rules

- **Data**: money is integer cents, dates are `YYYY-MM-DD`, times `HH:MM`, weekdays ISO 1..7. Every read filters `deleted = 0`. Delete with `remove()` (tombstone), never `DELETE`.
- **Schema changes**: append a new entry to `MIGRATIONS` in `src/db/schema.ts`; never edit a shipped one. Add new synced columns to `COLUMNS` as well.
- **Writes** go through `save()` / `remove()` / `transaction()` in `src/db/db.ts` so rows get a clock stamp and live queries update.
- **UI**: build from `@/ui/kit` and the CSS variables in `src/ui/tokens.css` (CSS Modules next to each component); no hard-coded colors. Motion is CSS only and must honor `prefers-reduced-motion` (no movement). Use real HTML elements (`button`, `a`, `input`, `dialog`), an accessible name on every icon-only control, and touch targets of at least 44 px. Check light and dark, phone width and desktop width.
- **Text**: no hard-coded user-facing strings. Use `const t = useT()` in components (or the global `t()` outside React) with keys in `src/i18n/locales/en/*.json`, and add the same keys to every other language (`npm test` enforces identical key sets). Use `{{var}}` placeholders and `_one` / `_other` plurals, never string concatenation. In components format dates, times, numbers and money with `const f = useFormat()` (`src/domain/format.ts`), not by calling `localeTag()` or the raw formatters: React Compiler caches on argument identity, and `useFormat()` is what makes formatted values refresh when the language changes. Adding a language: see [docs/translations.md](docs/translations.md).
- **Tests** for real logic only (money, charges, merge, calendar occurrences, reminder planning): deterministic, in `__tests__/*.test.ts` next to the code (Vitest).
- No analytics, trackers or required backend services.

By contributing you agree your work is released under the [MIT license](LICENSE).
