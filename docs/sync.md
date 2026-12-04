# Sync

Lessonbook works fully offline and on one device by default. If you want the same data on your phone, tablet and computer, connect your **Google Account**: Settings → Sync → **Connect Google Account**. That is the only thing to do. There is no Lessonbook server and no Lessonbook account; your data goes to a private, app-only folder in *your own* Google Drive (`appDataFolder`), which only Lessonbook can read. It is hidden from the Drive website and from other apps.

- First device: sign in, and your data is uploaded.
- Another device: sign in with the same Google Account. Everything already in Drive is pulled and merged **before** this device uploads anything, so a new device simply ends up with your data.
- After that it is automatic: on app start, when you come back to the app, about 5 seconds after you change something, and with **Sync now**.
- Offline? Keep working. Changes are kept on the device and sync when the connection returns.
- **Disconnect** stops syncing and signs out. Nothing is deleted on the device or in Drive.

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
  "deviceId": "a6eff532", "deviceName": "Pixel 9", "exportedAt": "2026-12-04T10:00:00.000Z",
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
   | Web / PWA | Web application | Authorized JavaScript origins: your site (`https://lessons.example.org`, and `http://localhost:8081` for development). Authorized redirect URIs: `https://lessons.example.org/oauth`, `http://localhost:8081/oauth` |
   | iOS / iPadOS | iOS | Bundle ID `org.lessonbook.app` (or yours, from `app.json`) |
   | Android | Android | Package `org.lessonbook.app`, SHA-1 of the signing certificate (debug keystore for dev builds, your release/Play signing key for releases). Under *Advanced settings* enable **custom URI scheme** |
   | Windows, macOS, Linux apps | Desktop app | No settings (loopback redirects are implicit). Build it into the app with `GOOGLE_DESKTOP_CLIENT_ID` and `GOOGLE_DESKTOP_CLIENT_SECRET`, see [releasing.md](releasing.md) |

   Google accepts plain-HTTP redirects only for `http://localhost`, not for other hostnames such as `sync.localhost`, so sign in from `http://localhost:8081` when developing.
6. Give the client ID to the app, either way:
   - **In the app (per device):** Settings → Sync → **Advanced** → paste the client ID. It overrides a built-in one.
   - **At build time:** copy `.env.example` to `.env.local` and set `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`, `_IOS`, `_ANDROID`, then restart the dev server (Expo inlines these at build time). Client IDs are public identifiers, not secrets.

Without any client ID Settings shows the **Advanced** field expanded and the connect button disabled until you paste one.

### How sign-in works per platform

- **iOS / Android:** system browser sheet, authorization code with PKCE, refresh token kept in the Keychain / Keystore (`expo-secure-store`). Redirect `org.lessonbook.app:/oauth` (the bundle/package id is registered as a URL scheme in `app.json`). Tokens refresh silently.
- **Web:** a full-page redirect to Google and back to `/oauth`, then back to the page where you started (Settings or onboarding). Popups are avoided on purpose: they lose their opener under `Cross-Origin-Opener-Policy`. Web has no refresh token (browser clients cannot keep one safely), so the access token lasts about an hour; after that the next sync shows **Sign in to Google again**, one tap. The token is kept in this browser's local database only.
- **Desktop apps (Electron):** Google blocks sign-in inside embedded browsers, so the app opens the system browser (authorization code with PKCE, loopback redirect `http://127.0.0.1:<random port>/` served once by the app, `desktop/oauth.js`). The refresh token is kept in the app's local database like on the web, and tokens refresh silently, so the app stays connected.

## Web storage persistence

On the web the database lives in the browser's origin-private file system (OPFS) through `expo-sqlite`'s WebAssembly build, and it persists across reloads and restarts. It does **not** need cross-origin isolation: the app uses only the asynchronous SQLite API, and `SharedArrayBuffer` (which needs the COOP/COEP headers) is only used by the synchronous API. This was checked in a page with `crossOriginIsolated === false`: a value written, reloaded, read back. Clearing site data erases the database, so connect Google or export a backup before doing that. The browser may also evict storage of sites you rarely open unless persistent storage is granted (installing the PWA helps).

Avoid `Cross-Origin-Opener-Policy: same-origin` on your host: it is unnecessary here and breaks popup-based sign-in flows.

## Limitations

- **Tombstones are kept forever.** Deleted rows stay in every snapshot so deletions keep replicating. Files grow slowly; a teacher's data stays far below a megabyte per year of lessons.
- **Snapshot per device.** A device that is retired leaves its `lessonbook-<id>.json` behind; it is cheap and harmless, and still merged (idempotently). Restoring a whole device from an OS-level backup can resurrect an **old device id**: two live devices with the same id would overwrite each other's file, and the older state could be re-uploaded (rows still merge by timestamp, so the newer edits survive in the other device's own file).
- **Row-level last-writer-wins**, no field-level merge (see above).
- **Free-tier Google quotas** are far above what this app uses (a handful of small requests per sync).
- **Web access tokens last about an hour** (no refresh token), so a tab left open overnight needs one tap to continue.
- **Testing-mode Google projects** expire refresh tokens after 7 days (see setup, step 4).
- Native sign-in and secure token storage were not run on a device or simulator in this environment; the web flow, the merge engine and the Drive client (against a fake) are covered by tests and browser checks.
