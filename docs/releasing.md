# Releasing

Lessonbook is a web app: every push to `main` deploys to GitHub Pages ([`pages.yml`](../.github/workflows/pages.yml)). Versions and the changelog come from [release-please](https://github.com/googleapis/release-please).

## Cut a release

1. Merge work to `main` with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:` bumps the minor version, `fix:` the patch, `feat!:` / `BREAKING CHANGE` the major).
2. [`release.yml`](../.github/workflows/release.yml) keeps a release PR up to date (version in `package.json`, `CHANGELOG.md`).
3. Merge that PR: it tags `vX.Y.Z` and creates the GitHub Release. Never edit versions by hand.

## How testers get updates

Open <https://dodoflix.github.io/lessonbook/> (or the installed PWA). A new deploy shows **Update available · Reload**; nothing reloads on its own, so no unsaved edit is lost. Installed apps look for a new version whenever they become visible again.

The previous native release process (APK, EAS Update, signing key) is kept for reference in [`legacy/releasing-native.md`](../legacy/releasing-native.md).
