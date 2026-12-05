# Releasing

Lessonbook is a web app: GitHub Pages serves the latest release ([`pages.yml`](../.github/workflows/pages.yml), called by `release.yml` when a release is created). Pushes to `main` alone do not deploy. Versions and the changelog come from [release-please](https://github.com/googleapis/release-please).

## Cut a release

1. Merge work to `main` with [Conventional Commits](https://www.conventionalcommits.org/) (`feat:` bumps the minor version, `fix:` the patch, `feat!:` / `BREAKING CHANGE` the major).
2. [`release.yml`](../.github/workflows/release.yml) keeps a release PR up to date (version in `package.json`, `CHANGELOG.md`). It runs only after CI passed on the `main` commit, like the Pages deploy.
3. Merge that PR: once CI passes on the merge commit, it tags `vX.Y.Z`, creates the GitHub Release and deploys that tag to Pages. A red merge commit releases nothing until a fix lands. Never edit versions by hand. To redeploy a release, run the Pages workflow manually on its tag.

## How testers get updates

Open <https://dodoflix.github.io/lessonbook/> (or the installed PWA). A new deploy shows **Update available · Reload**; nothing reloads on its own, so no unsaved edit is lost. Installed apps look for a new version whenever they become visible again.
