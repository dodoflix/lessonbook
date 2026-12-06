# Sync

Lessonbook works fully offline and on one device by default. If you want the same data on your phone, tablet and computer, connect your **Google Account**: Settings → Sync → **Connect Google Account**. That is the only thing to do. There is no Lessonbook server and no Lessonbook account; your data goes to a private, app-only folder in *your own* Google Drive (`appDataFolder`), which only Lessonbook can read. It is hidden from the Drive website and from other apps.

- First device: sign in, and your data is uploaded.
- Another device: sign in with the same Google Account. Everything already in Drive is pulled and merged **before** this device uploads anything, so a new device simply ends up with your data.
- After that it is automatic: on app start, when you come back to the app, about 5 seconds after you change something, and with **Sync now**.
- Offline? Keep working. Changes are kept on the device and sync when the connection returns.
- **Disconnect** stops syncing and signs out. Nothing is deleted on the device or in Drive.

**Delete data** (Settings → Data) can erase this device only, or this device and everything in Drive; see [Erasing data](#erasing-data).

Backup files (Settings → Backup) are separate: they work without any account, and restoring merges, it never overwrites newer data.

## How it works

```mermaid
flowchart LR
    A[(SQLite on device A)] <--> EA[Sync engine]
    B[(SQLite on device B)] <--> EB[Sync engine]
    EA -- writes only lessonbook-A.json --> D[(Drive appDataFolder)]
    EB -- writes only lessonbook-B.json --> D
    D -- reads every other lessonbook-*.json --> EA
    D -- reads every other lessonbook-*.json --> EB
```

Each device writes **only its own file**, `lessonbook-<deviceId>.json`, so two devices never write the same file and there are no write conflicts. A file is a full snapshot:

```json
{
  "format": "lessonbook-sync", "version": 1, "schema": 1,
  "deviceId": "a6eff532", "deviceName": "Win32", "exportedAt": "2026-12-04T10:00:00.000Z",
  "tables": { "students": [ { "id": "…", "updated_at": "1796333325727.0000.a6eff532", "deleted": 0, "name": "…" } ], "...": [] }
}
```

All rows are included, deleted ones as tombstones (`deleted: 1`).

### A sync round (`src/sync/engine.ts`)

1. List `lessonbook-*.json` in Drive. Skip files whose version (md5/modified time) is unchanged since the last round.
2. Download each other device's file, parse it defensively (a corrupt or half-uploaded file is skipped this round and retried; it never blocks the rest), and merge.
3. Write the won rows into SQLite in one transaction, with one change notification, and move the local clock past the newest remote stamp.
4. Upload our own snapshot, unless it is byte-for-byte what we uploaded last time.

### Conflict model (`src/sync/merge.ts`)

Per row, **the newer `updated_at` wins**; a row missing locally is added. `updated_at` is a hybrid logical clock (`<ms>.<counter>.<deviceId>`, see `src/db/hlc.ts`), so comparing the strings orders edits even when device clocks differ a little, and the device id breaks ties deterministically. Properties, all covered by `src/sync/__tests__`:

- idempotent: merging the same file twice changes nothing;
- commutative: A∪B = B∪A, so the order in which devices sync does not matter;
- deletes are tombstones, so a deletion wins over an older edit and an edit made after a deletion brings the row back;
- columns unknown to this app version (from a newer schema) are ignored, and rows are written raw: they are never re-stamped, so merging does not make old data look new.

The granularity is the row. If two devices edit the *same* student offline, the last edit wins for the whole row; edits to different rows never conflict.

## Erasing data

Settings → Data → **Delete data** (`src/features/erase`):

- **Erase this device** closes the database worker and deletes the OPFS pool (`removeVfs()`, then it checks the directory is gone), the install-hint counters in `localStorage` (only those keys: the origin is shared with other GitHub Pages apps), and reloads into onboarding. Everything device-local lives in that database: the PIN record, the Google tokens and account hint, sync bookkeeping. The service worker's app-shell cache holds no user data and stays. Drive is not touched. A second window of the app that is open (waiting for the database, or still holding its files) refuses the erase until it is closed.
- **Erase everything** (only while connected) first stops sync, then writes the marker `lessonbook-wiped.json` (`{ "at": <ISO>, "by": <deviceId> }`), deletes every other `lessonbook-*` file in Drive (all devices' snapshots), revokes the token, and then erases the device. The marker goes first so a device that syncs during the deletion is stopped instead of re-uploading into a half-empty Drive. If any Drive call fails (offline, signed out) the local data is not touched and the message says so; trying again finishes the job. If erasing this device fails after Drive was erased, the retry skips Drive.
- Both ask for the typed word (`settings.erase.word.value`; compared case-insensitively with Turkish `İ`/`ı` folded), offer an export first, and ask the PIN when the earnings PIN is on.

**Other devices.** A sync round that finds the marker newer than its own last successful sync (`sync_last`, minus 2 minutes of clock skew) merges and uploads nothing, and the status becomes `wiped`: Settings shows "Your Lessonbook data in Google Drive was erased from another device" with **Erase this device too** (same confirmation) and **Keep this device's data and upload it again** (deletes the marker, then the next round uploads this device's file). Nothing is ever erased on another device automatically. A device that never synced, the device that erased, and a device that signed in after the erase are not stopped; the marker stays in Drive for devices that have not synced yet. **Sync now** re-checks the marker.

## Setup for people who build the app themselves

Release builds can ship with a built-in Google client ID so users only tap **Connect Google Account**. If you build from source, or prefer to keep sync under your own Google project, create a free client ID (about 10 minutes, no payment, no verification needed):

### Google Drive

1. Open the [Google Cloud Console](https://console.cloud.google.com/) and create a project (any name).
2. **APIs & Services → Library → Google Drive API → Enable.**
3. **Google Auth Platform** (OAuth consent screen): user type **External**, app name "Lessonbook", your email as support/developer contact. Add the scope `https://www.googleapis.com/auth/drive.appdata` (plus `openid` and `email`, used only to show which account is connected).
4. Publishing status:
   - **Testing** works immediately for the test users you list (**Audience → Test users**, up to 100). Google expires refresh tokens of apps in Testing after **7 days**, so the app asks you to sign in again weekly.
   - **In production** removes the 7-day limit. The scopes above are not in Google's sensitive/restricted lists [INFERENCE: confirm in the scope list of your console], so no review is normally required, only an unverified-app notice at first sign-in.
5. **Credentials → Create credentials → OAuth client ID.** Create the types you need:

   | Platform | Client type | Settings |
   | --- | --- | --- |
   | Web / PWA | Web application | Authorized JavaScript origins: your site (`https://lessons.example.org`, and `http://localhost:5173` for development). Authorized redirect URIs: `https://lessons.example.org/oauth`, `http://localhost:5173/oauth` |

   Google accepts plain-HTTP redirects only for `http://localhost`, not for other hostnames such as `sync.localhost`, so sign in from `http://localhost:5173` when developing.
6. Give the client ID to the app, either way:
   - **In the app (per device):** Settings → Sync → **Advanced** → paste the client ID. It overrides a built-in one.
   - **At build time:** copy `.env.example` to `.env.local` and set `VITE_GOOGLE_CLIENT_ID`, then restart the dev server (Vite inlines it at build time). For GitHub Pages set the repository variable `VITE_GOOGLE_CLIENT_ID`. Client IDs are public identifiers, not secrets.

Without any client ID Settings shows the **Advanced** field expanded and the connect button disabled until you paste one.

### How sign-in works

- a full-page redirect to Google and back to `/oauth`, then back to the page where you started (Settings or onboarding). Popups are avoided on purpose: they lose their opener under `Cross-Origin-Opener-Policy`. The token and its expiry are kept in this browser's local database only.
- **Why the token can't simply be refreshed.** A backend-free web app cannot get a refresh token from Google (the code flow for web clients needs a client secret; Google's token client needs a popup and a tap; Google's sign-in page cannot be loaded in a hidden frame). So the access token lasts about an hour, and renewing it means one quick full-page round trip with `prompt=none` and the remembered account (`login_hint`): no UI, it succeeds while your Google session lives.
- **When the app renews, so you don't notice** (`src/sync/auth.ts`):
  - **At launch:** if Drive is connected and the token is missing, expired or has under 10 minutes left, the renewal happens before the app appears, behind the loading screen, and returns to the exact URL you opened (path, query, and the page behind an open sheet).
  - **On coming back:** after the app was in the background for 5 minutes or more, with under 15 minutes of token left, and only when no sheet is open and no field is focused. It reads as the app relaunching.
  - **Sync now:** a tap on the button renews on the spot if the token is gone.
  - **Never mid-use.** If the token runs out or Drive answers 401 while you work, nothing is interrupted: the data stays on the device (it is the source of truth), the sync badge says **Will sync soon** (no warning colour), and the renewal happens at the next launch or return.
  - It never loops: at most one attempt per 10 minutes, and none while offline.
- **When Google refuses** the silent attempt (`login_required`, `interaction_required`, `consent_required`: its session ended or it needs you on screen), the app does not leave you working without sync: right after it opens, a calm sheet **Reconnect Google Drive** offers **Continue with Google** (the normal sign-in, which skips the account chooser) or **Not now**. Not now keeps working on this device and the sheet does not return until the next launch. It is never shown offline, during onboarding, over another sheet, or after you disconnected Drive yourself. Until you reconnect, phones show a small dot on the header's settings button (its name says "Google Drive needs reconnecting") and a one-line notice at the top of Today you can dismiss for the session; tablets and desktops have the sidebar badge ("Reconnect Google"). Anything that is not a refusal (offline, Google briefly unavailable) is not counted as one: changes wait ("Will sync soon") and the next launch tries again. After a refusal the next launch tries silently again after an hour.
- **Installed apps (including iOS home-screen apps) renew the same way as a browser tab**: the automatic renewal is the same redirect that **Reconnect** performs, so there is no platform exception.

## Web storage persistence

On the web the database lives in the browser's origin-private file system (OPFS) through `@sqlite.org/sqlite-wasm` in a Web Worker (`opfs-sahpool` VFS), and it persists across reloads and restarts. It does **not** need cross-origin isolation (no COOP/COEP headers). Checked in Chromium and WebKit: a value written, reloaded, read back. Clearing site data erases the database, so connect Google or export a backup before doing that. The browser may also evict storage of sites you rarely open unless persistent storage is granted (installing the PWA helps).

If two windows of the app are open (or the page before a reload is still shutting down), the one that does not own the files waits ("Lessonbook is open in another tab") and takes over when the other closes; it never falls back to an empty in-memory database next to the real one. The "Not saved on this device" line appears only when the browser offers no persistent storage at all (for example private browsing).

Avoid `Cross-Origin-Opener-Policy: same-origin` on your host: it is unnecessary here and breaks popup-based sign-in flows.

## Limitations

- **Tombstones are kept forever.** Deleted rows stay in every snapshot so deletions keep replicating. Files grow slowly; a teacher's data stays far below a megabyte per year of lessons.
- **Snapshot per device.** A device that is retired leaves its `lessonbook-<id>.json` behind; it is cheap and harmless, and still merged (idempotently). Restoring a whole device from an OS-level backup can resurrect an **old device id**: two live devices with the same id would overwrite each other's file, and the older state could be re-uploaded (rows still merge by timestamp, so the newer edits survive in the other device's own file).
- **The erase marker compares clocks.** Whether a device synced before an erase is decided by its own clock against the erasing device's clock (2 minutes of slack); a device whose clock is far off may be stopped needlessly (one tap resumes it) or not stopped.
- **Row-level last-writer-wins**, no field-level merge (see above).
- **Free-tier Google quotas** are far above what this app uses (a handful of small requests per sync).
- **Web access tokens last about an hour** (no refresh token). They are renewed at launch and on return (see above); only when Google has no session for you any more is one tap on **Continue with Google** needed.
- **Testing-mode Google projects** expire refresh tokens after 7 days (see setup, step 4).
- Sign-in is the web flow only; it, the merge engine and the Drive client (against a fake) are covered by tests and browser checks.
