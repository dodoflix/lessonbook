Lessonbook is an offline-first PWA: Vite + React 19 (React Compiler) + TypeScript, deployed to GitHub Pages under `/lessonbook/`.

## Commands

```bash
npm run dev          # dev server (http://localhost:5173); /__kit = component showcase
npm run lint:styles  # style guard: no CSS / className / style outside src/ui
npm run typecheck    # tsc --noEmit
npm test             # vitest run
npm run build        # production build; build:pages uses base /lessonbook/
```

Run lint:styles, typecheck and tests before declaring any task done.

## Routing

- `react-router` (`createBrowserRouter`, basename from `import.meta.env.BASE_URL`). Route files live in `src/routes/` (one component per route, table in `src/routes/README.md`); keep non-route code (components, hooks, utils) elsewhere.
- Sheet routes (`/log`, `/session`, `/payment`, `/student-form`, `/group-form`, `/avatar`, `/report/:id`) render as a dialog over the page they were opened from: open with `openModal(path)` and close with `closeModal()` from `@/nav` (never plain `navigate` for sheets). `navigate()` from `@/nav` works outside React.

## Lessonbook conventions

Overview: `README.md`, usage: `docs/usage.md`, hosting: `docs/deploying.md`, design: `docs/architecture.md`, sync: `docs/sync.md`.

- Offline-first, zero backend, no accounts, no telemetry. All data is local SQLite (`src/db`, worker + opfs-sahpool).
- Data: money = integer cents, dates `YYYY-MM-DD`, times `HH:MM`, weekdays ISO 1..7. Every read filters `deleted = 0`. Write with `save` / `remove` / `transaction` (never raw `DELETE`).
- Schema changes: append to `MIGRATIONS` in `src/db/schema.ts` (never edit shipped entries) and update `COLUMNS`.
- A lesson stores a `rate_cents` snapshot; charge rules live in `src/domain/charges.ts`.
- UI: styles only in `src/ui`; features compose kit components (`@/ui/kit`) and toggle props, never `className`/`style`/CSS of their own; `npm run lint:styles` enforces it. A new look is a new kit prop or component. Kit: CSS Modules per component and the tokens in `src/ui/tokens.css`; no hard-coded colors, 44px touch targets, real HTML semantics, check light/dark and phone/desktop widths.
- Sync is Google Drive only (`src/sync`, `docs/sync.md`); don't add other targets without discussion.
- Calendar sessions are computed, not stored: `slots` + `events` expand in `src/features/calendar/occurrences.ts`; a lesson completes a session through `lessons.event_key`.
- User-facing text goes through `t()` / `useT()` (`src/i18n`); add every key to all languages in `src/i18n/locales/`; in components format dates/times/numbers/money with `useFormat()` (never `localeTag()` directly, React Compiler would cache stale strings).
- Optional earnings PIN (`src/features/privacy`, device-local meta, not encryption): while locked, `useFormat().money` and `<Money>` return a mask, and the Money tab and payment sheet show `LockedState`. Any new place that shows an amount must use them, never `formatMoney` directly; `useFormat()` returns a new object per language and lock state, so cached strings refresh on (un)lock.
- Motion is CSS and must honor `prefers-reduced-motion`.
- Tests only for real logic, in `__tests__/*.test.ts` next to the code (Vitest, `vi` instead of `jest`).
