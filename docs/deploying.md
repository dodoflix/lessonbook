# Deploying

Lessonbook is a static web app: `npm run build` writes a plain static site to `dist/` that works on any static host. No special response headers are needed. The hosted copy is <https://dodoflix.github.io/lessonbook/>, deployed from `main` by [`pages.yml`](../.github/workflows/pages.yml); releases are described in [releasing.md](releasing.md).

```bash
npm run build         # base path from BASE_PATH, default /
npm run build:pages   # base path /lessonbook/
npm run preview       # serve the build locally
```

## Single-page fallback

Unknown paths must serve `index.html`: deep links and the Google sign-in return page `/oauth` depend on it.

- **Vercel**: [`vercel.json`](../vercel.json) rewrites to `index.html`.
- **Cloudflare Pages / Netlify**: add the usual SPA fallback (`/* /index.html 200`).
- **GitHub Pages**: copy `dist/index.html` to `dist/404.html` after the build. A project site lives under `/<repo>/`, so build with `BASE_PATH=/<repo>/` (`npm run build:pages` does it for `/lessonbook/`); a user or organization site, or a custom domain, needs no base path. `pages.yml` does all of this on every push to `main`.

## Install and offline (PWA)

`vite-plugin-pwa` (Workbox `generateSW`) writes the manifest (id, start URL and scope are the base path) and a service worker that precaches the app shell, hashed JS and CSS, fonts, the SQLite WASM and the legal pages, with a single-page navigation fallback. Icons are in [`public/icons`](../public/icons), rendered from [`assets/icon.svg`](../assets/icon.svg).

- When a new version is ready the app shows **Update available · Reload**; nothing reloads on its own, so no unsaved edit is lost.
- Google sign-in and Drive requests are cross-origin and never touched by the service worker.
- Chrome and Edge keep the Google sign-in redirect inside the installed app window and return to `/oauth`, which is inside the PWA scope. iOS standalone web apps may hand the Google page to Safari; the return to `/oauth` then lands in Safari, not in the home-screen app (its storage is separate), so on iOS connect Google in Safari.

How people install it: [usage.md](usage.md#install-and-offline).

## Google sign-in on your host

The OAuth Web client needs your site as an authorized JavaScript origin and `<origin><base path>oauth` as a redirect URI. For the hosted app that is the origin `https://dodoflix.github.io` and the redirect `https://dodoflix.github.io/lessonbook/oauth`. Without a client ID in the build, people can paste their own in Settings → Sync → Advanced, or you build with `VITE_GOOGLE_CLIENT_ID` (see [`.env.example`](../.env.example)). Step-by-step setup: [sync.md](sync.md).
