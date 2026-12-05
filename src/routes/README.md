# Routes and slice hand-off

Branch `vite`. Every route is a file in this folder exporting one named component; `index.tsx` holds the table. Replace the **body** of your placeholder, keep the file and export name (so the table, `App.tsx` and other slices keep working). Placeholders use `PagePlaceholder` / `SheetPlaceholder` (`Placeholder.tsx`): delete those imports once you replace them.

## Route table

| URL | File / export | Kind | Owner | Notes |
| --- | --- | --- | --- | --- |
| `/` | `today.tsx` `Today` | page (tab) | Today / Calendar | Keep `<SettingsLink />` in the header `actions` (phone-only gear) |
| `/calendar` | `calendar.tsx` `Calendar` | page (tab) | Calendar | |
| `/students` | `students.tsx` `Students` | page (tab) + layout | People | Layout route: render the list and `<Outlet />` (detail); split view ≥ 1000px is yours |
| `/students/:id` | `student-detail.tsx` `StudentDetail` | page (child of `/students`) | People | |
| `/students/group/:id` | `group-detail.tsx` `GroupDetail` | page (child of `/students`) | People | |
| `/money` | `money.tsx` `Money` | page (tab) | Money | |
| `/settings` | `settings.tsx` `Settings` | page (tab; sidebar on ≥ 768, gear on phone) | Settings / Sync | |
| `/onboarding` | `onboarding.tsx` `Onboarding` | full page, no shell | Onboarding | Placeholder just calls `finishOnboarding()`. Reachable only until onboarded |
| `/oauth` | `oauth.tsx` `OAuthReturn` | full page | done (foundation) | Google redirect target; reachable before and after onboarding |
| `/log` | `log.tsx` `Log` | sheet | Capture | Logs and plans lessons (future date/time → planned session, repeat weekly → series). `?studentId=&groupId=&lessonId=&eventKey=&date=&time=&status=` |
| `/session` | `session.tsx` `Session` | sheet | Calendar | `?key=&date=` |
| `/payment` | `payment.tsx` `Payment` | sheet | Money | `?studentId=` \| `?groupId=` \| `?id=` |
| `/student-form` | `student-form.tsx` `StudentForm` | sheet | People | `?id=` (create when absent) |
| `/group-form` | `group-form.tsx` `GroupForm` | sheet | People | `?id=` |
| `/avatar` | `avatar.tsx` `Avatar` | sheet | Avatar | `?studentId=` \| `?teacher=1` |
| `/report/:id` | `report.tsx` `Report` | sheet | People | |
| `/export` | `export.tsx` `Export` | sheet | Money | Excel / CSV / PDF / JSON of lessons, payments and the summary. `?from=&to=` (period shown behind), `?studentId=` \| `?groupId=` |
| `/__kit` | `src/ui/showcase/Showcase.tsx` | dev only (not in production builds) | foundation | Every kit component, light/dark |

Unknown URLs redirect to `/`. Before onboarding every URL except `/oauth` redirects to `/onboarding`.

## Sheets (modal routes)

Sheet routes render a `<dialog>` over the page they were opened from (background-location pattern); a direct load renders them over Today. In `@/nav` (works inside and outside React):

- `openModal('/log?studentId=…')`: open a sheet over the current page. Never use `navigate`/`<Link>` for sheets (the page behind would be lost). A sheet opened from a sheet keeps the original page behind it (only the top sheet is mounted).
- `closeModal()`: back to the page below (history back), or Today after a direct load. Pass it as `onClose` of `<Sheet>`; `Sheet` calls it after its exit animation.
- `navigate(to, opts)` for ordinary navigation. Read params with `useSearchParams()` / `useParams()` from `react-router`.

```tsx
export function Log() {
  const t = useT();
  return (
    <Sheet title={t('common.logLesson')} onClose={closeModal} primary={{ label: t('common.actions.save'), onPress: save }}>
      <Field label={…} autoFocus />   {/* autoFocus works inside Sheet (it is applied after the dialog opens) */}
    </Sheet>
  );
}
```

Esc and backdrop click close, Ctrl/⌘+Enter runs `primary.onPress`, focus is trapped and the page behind is inert (native `<dialog>`).

## Shell, sections and colours

- `Shell` (src/shell) wraps every page: sidebar ≥ 768px (Log button with `N` hint, tabs incl. Settings, `SyncBadge`), bottom tabs + Log FAB on phones (Settings only via the gear). `N` opens `/log` anywhere outside inputs / open dialogs.
- `data-section` on the shell root (`today|calendar|students|money|settings`) switches the accent tokens (`--accent`, `--accent-soft`, `--accent-solid`, `--accent-ink`, `--accent-text`); sheets inherit the section of the page behind. `<Screen section="…">` / `data-section` on any element overrides locally.
- Phone content is padded for the tab bar by `Screen` (`--tabbar-inset`); custom scroll containers should use `padding-bottom: calc(var(--tabbar-inset) + var(--safe-bottom) + …)`.
- Breakpoints: ≥ 768 wide (sidebar), ≥ 1000 split, ≥ 1100 desktop. In CSS use `@media (min-width: 768px)`; in JS `useLayout()` → `{ wide, split, desktop }`.

## Kit (`@/ui/kit`) differences from the old React Native kit

Same names; DOM idioms instead of RN ones.

| Old | Now |
| --- | --- |
| `onPress` | `onClick` (Button, IconButton, Chip, ListRow; `Sheet`'s `primary.onPress` is unchanged) |
| `accessibilityLabel` / `a11y` | native `aria-label` (Chip keeps `a11y`, DateField/TimeField take `aria-label`) |
| `style` objects with RN tokens / `useTheme()` colours | CSS Modules + custom properties (`var(--muted)`, `var(--accent)`…). `Text` takes `tone` (`muted|faint|accent|danger|success|warning`) or `color` (any CSS colour) |
| `Text numberOfLines` | `Text lines` |
| `Text` is always a `span`/`View` text | `heading` renders `h2`; use `as="h1"`/`as="p"`… to override; `Screen` renders the `h1` |
| `ChipRow bg` | gone (edge fade is a CSS mask) |
| `Field` (TextInput) | `Field`: `onChange` (event) or `onChangeText(text)`, `multiline` → textarea, `hint`/`error` |
| `ListRow` (Pressable) | `ListRow`: `onClick` → button, `to` → real `<Link>`, neither → static row |
| `Divider inset` | `Divider` (no props) |
| `Reveal`/`SlideIn`/`Pop` (reanimated) | same names, CSS keyframes |
| `useTheme().c.*`, `palette[i]`, `sections` | tokens: `--text --muted --surface --surface-alt --border --success --danger --warning …`; identity colours: `style={identity(color)}` then `var(--id-fg)` / `var(--id-bg)` |
| `useLayout()` | `useLayout()` → `{ wide, split, desktop }` (no width/height) |
| `TabBarInset` context | CSS var `--tabbar-inset` |
| `Screen scroll/padded/section` | same, plus `maxWidth` (px; default readable column) |
| `Sheet` props | same (`title, onClose, primary, width, stable`); `onClose` runs after the exit animation |
| `Select`/`MultiSelect`/`Picker` | same props; searchable dialog, `Recent/All` via `sections`, ↑/↓/Enter, diacritic-insensitive (`fold`) |
| `DateField` / `TimeField` | same props (`label, value, onChange, min, max, autoOpen`, time: `minuteInterval, clearable`); native inputs, display follows `lang` |
| `Toggle` | same props (`label, value, onChange`), native checkbox `role=switch` |
| `Segmented` | same props, native radios under a sliding thumb |
| `Avatar`, `Money`, `Card`, `Section` (`icon`, `tint`), `IconBadge`, `HeaderGlow`, `EmptyState`, `Loading`, `Capped`, `RainbowRing`, `celebrate()` + `CelebrationHost` | same names and props (`Card`/`Section` take `className` instead of `style`) |

Haptics, `useStatusFade`, `PressableScale`, iOS SF symbols, `NativeSegmented` and `symbols.ts` are gone. Icons: `Icon name="…"` still takes **Feather names**; each maps to a lucide icon in `src/ui/icons.tsx` (add a line there for a new one).

## Foundation notes for slices

- **DB** (`@/db/db`): API identical to the old one (`openDb`, `query`, `first`, `useQuery`, `useFirst`, `save`, `remove`, `transaction`, `notify`, `subscribe`, `getMeta/setMeta`, `getDeviceId`, `newId`, `nowIso`). Differences: `getDb()` is gone; for a raw write that must bypass `save()` use `run(sql, params)` (then `notify()`); `first()` returns `T | null`. `useDbStatus()` → `{ state: 'opening'|'ready'|'locked'|'error', memory, error }`; the shell already gates on it, so feature code can assume the DB is open. A write inside `transaction()` must not call `transaction()` again.
- **Tests**: Vitest with globals (`describe/it/expect/vi`), node environment; add `// @vitest-environment jsdom` to a test file that needs the DOM. Tests that import `@/db/db` should `vi.mock('@/db/db', …)`.
- **Ported and done** (copied from legacy, imports fixed): `db/{schema,hlc,sample,settings}`, `domain/**`, `i18n/**` (device language from `navigator.languages`; added `ui.otherTab.*`, `ui.memory`), `sync/{merge,engine,snapshot,drive,types,status,messages,secrets,google,manager,backup,store,index,webPath,SyncBadge}`, `features/calendar/{occurrences,series,actions,ics,layout,useNow}`, `features/capture/{data,milestones,schedule}`, `features/money/{balance,periods,report,payday}`, `features/people/{data,logic,report}`, `features/onboarding/{data,decide,state}`, `features/reminders/*` (web only: `platform.web.ts` is now `platform.ts`; `ReminderHost`; `ReminderSettings` is the Settings slice's), `features/avatar/{spec,parts,Character,index}` (plain SVG).
- **Still in `legacy/src/` for slices to port** (UI and anything that touched RN/Expo): every screen/section component under `features/*` (e.g. `LogForm`, `OwnerPicker`, `rows`, `capture/util.ts`, `calendar/{CalendarScreen,NewSession,ScheduleSection,SessionDetail,UpNext,forms,ui,share}`, `money/{BillingSettings,LessonCount,PaydayField,share}`, `people/*`, `onboarding/{Flow,Steps,parts,Dots,Confetti}`, `avatar/AvatarCreator`, `reminders/ReminderSettings`, `sync/SyncSettings`, `ui/currency.tsx`), and `app/*` screens. Exports from `features/avatar/index.ts` no longer include `AvatarCreator` (add it back when ported). `features/reminders/index.ts` exports only `ReminderHost`.
- **Backup**: `exportBackup()` (no argument; browser download) and `previewBackup(file: File)` → `RestorePreview` then `restoreBackup(preview)`; use `<input type="file">` for the picker. `shareTitle` i18n key is now unused.
- **Sync**: web-only implicit flow. `redirectUri()` = `<origin><BASE_URL>oauth`. Client ID: `VITE_GOOGLE_CLIENT_ID` (repo variable renamed in `pages.yml`) or Settings → Advanced.
- **Env**: `.env.local` uses `VITE_GOOGLE_CLIENT_ID`.
- **Sample data / reminders prompt**: the native-only "ask notification permission" alert path was removed; the browser prompt is raised by `askPermission()` from a user gesture (Settings).
