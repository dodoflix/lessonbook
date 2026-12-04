# Releasing

## Cut a release

1. Merge work to `main` using [Conventional Commits](https://www.conventionalcommits.org/): `feat:` (minor), `fix:`/`perf:` (patch), `feat!:` or a `BREAKING CHANGE:` footer (major). `docs:`, `ci:`, `chore:` and `test:` do not release.
2. [release-please](https://github.com/googleapis/release-please) keeps one open PR, "chore(main): release X.Y.Z", with the changelog and the bumped version (`package.json`, `app.json` `expo.version`, `CHANGELOG.md`).
3. Merge that PR. It tags `vX.Y.Z` and creates the GitHub Release. The same [`release.yml`](../.github/workflows/release.yml) run then builds the signed APK, attaches `lessonbook-vX.Y.Z.apk` to the release, publishes an EAS Update to channel `production` and adds the Expo Go link to the release notes. The [`desktop.yml`](../.github/workflows/desktop.yml) workflow (called from `release.yml`) builds the Windows, macOS and Linux apps and attaches them too.

Never edit versions by hand. The Android `versionCode` and iOS `buildNumber` are derived from the version by [`plugins/withRelease.js`](../plugins/withRelease.js): `major*10000 + minor*100 + patch` (1.2.3 gives 10203). Keep minor and patch below 100.

Every push to `main` also builds an APK (workflow artifact `lessonbook-apk`, named `lessonbook-vX.Y.Z-<sha>.apk`) and publishes an EAS Update to channel `preview`.

## How testers install

- **Android**: download the APK from [Releases](https://github.com/dodoflix/lessonbook/releases), open it, allow installs from unknown sources. Updates install over the old version because every release is signed with the same key. The APK targets arm64 phones and x86_64 emulators. Builds listen to the EAS Update channel they were built for and can pick up same-version updates over the air.
- **iPhone, iPad or any Expo Go user**: install [Expo Go](https://expo.dev/go) and open the `exp://u.expo.dev/...` link from the release notes (or scan the QR code on the dashboard link next to it). This is free and works now. Expo Go has no Lessonbook native Google sign-in, so sync is unavailable there.
- **Web**: <https://dodoflix.github.io/lessonbook/>.
- **Windows, macOS, Linux**: download from [Releases](https://github.com/dodoflix/lessonbook/releases). The apps are not signed (no paid certificates), so each OS warns on first run:
  - **Windows** (`Lessonbook-Setup-X.Y.Z.exe`): SmartScreen says "Windows protected your PC". Click **More info**, then **Run anyway**. It installs per user (no admin rights) and updates itself.
  - **macOS** (`Lessonbook-X.Y.Z.dmg`, Apple Silicon and Intel): drag Lessonbook to Applications, then right-click it, **Open**, **Open** (once). If macOS says it is damaged, run `xattr -cr /Applications/Lessonbook.app`. No auto-update on macOS: download the new `.dmg` yourself.
  - **Linux**: `Lessonbook-X.Y.Z.AppImage` (`chmod +x Lessonbook-X.Y.Z.AppImage`, then run it; it updates itself) or `Lessonbook-X.Y.Z.deb` (`sudo apt install ./Lessonbook-X.Y.Z.deb`; no auto-update). If the AppImage does not start on Ubuntu 24.04 or newer (restricted unprivileged user namespaces), run it with `--no-sandbox` or use the `.deb`.

### iOS later (TestFlight)

An installable iOS build (TestFlight or ad hoc) needs a paid Apple Developer account, which this project does not have. Once one exists, [`eas.json`](../eas.json) is ready:

```bash
npx eas-cli@latest build -p ios --profile production
npx eas-cli@latest submit -p ios
```

## Desktop apps

[`desktop/`](../desktop) is an [Electron](https://www.electronjs.org) shell (its own `package.json`, so Electron never touches the Expo install) around the exported web app. Electron bundles Chromium, where the web storage (SQLite on OPFS) is verified; WebKit-based shells were not reliable. The app is loaded from the custom origin `app://lessonbook/` (stable origin, so the database persists), single-instance, external links open in the system browser.

- **Google sign-in** cannot run in an embedded browser, so the shell implements Google's installed-app flow in the main process (`desktop/oauth.js`: PKCE, loopback redirect on `127.0.0.1`, system browser) and exposes it to the web app as `window.lessonbookDesktop` (`desktop/preload.js`, used by `src/sync/google.ts`). It uses a separate OAuth client of type **Desktop app**: the repository variable `GOOGLE_DESKTOP_CLIENT_ID` and the secret `GOOGLE_DESKTOP_CLIENT_SECRET` (for installed apps Google treats the secret as non-confidential; it is still never committed). CI writes them to `desktop/build-config.json` (gitignored) through `desktop/scripts/stage.js`, which locally falls back to `GOOGLE_DESKTOP_CLIENT_ID` in `.env.local` and `~/.lessonbook-secrets/desktop-client-secret.txt`.
- **Updates**: electron-updater reads `latest.yml` / `latest-linux.yml` from the GitHub Release (Windows installer and AppImage). macOS builds are only ad-hoc signed, which blocks auto-update.
- **Build locally**:

  ```bash
  npx expo export --platform web          # repo root, base path "/"
  cd desktop && npm ci && npm run stage   # copies ../dist to desktop/web, writes build-config.json
  npm start                               # run the shell
  npm run dist -- -c.extraMetadata.version=1.2.3   # installers for the current OS into desktop/dist
  ```

- **Manual build in CI**: Actions, Desktop, Run workflow (artifacts only, nothing is published).

## Signing key custody

Android releases are signed with `~/.lessonbook-secrets/release.keystore` (alias `lessonbook`, SHA-1 `00:3C:88:BD:F4:0D:88:DB:AE:A5:0D:68:B2:11:10:8A:83:01:9D:69`). **Back it up together with `store-password.txt` somewhere safe.** If it is lost, testers must uninstall the app (losing local data not synced or backed up) before they can install a build signed with a new key, and the Google OAuth Android client must be re-registered with the new SHA-1.

CI reads it from the repository secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS` and `ANDROID_KEY_PASSWORD`; `plugins/withRelease.js` wires them into the generated Gradle project through environment variables. Without them a release build is debug-signed.

## EAS Update (EXPO_TOKEN)

The `EXPO_TOKEN` repository secret is an Expo access token (a robot user with publish and view permission is enough). Without it the EAS jobs skip cleanly. To add or rotate it: Expo dashboard, Access tokens, create a token, then `gh secret set EXPO_TOKEN`.

The project is linked to <https://expo.dev/accounts/dodoflix/projects/lessonbook> (`extra.eas.projectId` and `owner` in `app.json`). Channels `development`, `preview` and `production` exist, each pointing at the branch of the same name. `runtimeVersion` uses the `appVersion` policy: an update only reaches builds with the same app version, which the release flow bumps on every release, so a native dependency change never reaches an older binary.

## Public build variables

Builds inline the repository variables `EXPO_PUBLIC_GOOGLE_CLIENT_ID_WEB`, `_IOS` and `_ANDROID` (public OAuth client IDs, see [sync.md](sync.md)); the desktop apps use `GOOGLE_DESKTOP_CLIENT_ID` (variable) and `GOOGLE_DESKTOP_CLIENT_SECRET` (secret). Change them with `gh variable set` / `gh secret set`.

## Repository settings

release-please needs Settings, Actions, General, "Allow GitHub Actions to create and approve pull requests". PRs opened by the workflow's token do not trigger other workflows, so the release PR gets no CI run; it only changes version files and the changelog.
