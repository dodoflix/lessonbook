/* Lessonbook service worker, generated into dist/sw.js by scripts/pwa.mjs, which fills in the precache list below. */
const { id, shell, assets } = __PRECACHE__;
const SHELL = `lb-shell-${id}`; // revisioned pages, icons, manifest: refetched whenever the build changes
const ASSETS = 'lb-assets'; // content-hashed JS/CSS/fonts/wasm: kept across builds
const at = (p) => new URL(p, self.registration.scope).href;
const scopePath = new URL(self.registration.scope).pathname;

self.addEventListener('install', (e) => {
  e.waitUntil(
    (async () => {
      const [shellCache, assetCache] = await Promise.all([caches.open(SHELL), caches.open(ASSETS)]);
      await Promise.all([
        ...shell.map((p) => shellCache.add(new Request(at(p), { cache: 'reload' }))),
        ...assets.map(async (p) => (await assetCache.match(at(p))) || assetCache.add(at(p))),
      ]);
    })(),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k !== SHELL && k !== ASSETS) await caches.delete(k);
      const keep = new Set(assets.map(at));
      const assetCache = await caches.open(ASSETS);
      for (const r of await assetCache.keys()) if (!keep.has(r.url)) await assetCache.delete(r);
      await self.clients.claim();
    })(),
  );
});

// The page asks for this when the user taps "Reload" on the update toast.
self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting') self.skipWaiting();
});

// Navigations (the SPA and the static legal pages): network first so a new deploy is picked up, cached copy offline.
// The fresh page is deliberately not cached: it must stay consistent with the precached assets of this build.
async function page(url) {
  const rel = url.pathname.slice(scopePath.length).replace(/\/$/, '');
  const key = shell.includes(`${rel}/index.html`) ? `${rel}/index.html` : 'index.html';
  try {
    const res = await fetch(at(key), { cache: 'no-cache', signal: AbortSignal.timeout(4000) });
    if (res.ok) return res;
  } catch {
    /* offline or slow: fall through to the cache */
  }
  return (await (await caches.open(SHELL)).match(at(key))) ?? Response.error();
}

// Same-origin GETs only: Google sign-in and the Drive API are cross-origin and never reach the cache.
self.addEventListener('fetch', (e) => {
  const { request } = e;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin) return;
  if (request.mode === 'navigate') return e.respondWith(page(url));
  e.respondWith(
    caches.match(request).then(
      (hit) =>
        hit ||
        fetch(request).then((res) => {
          // Assets that are not precached (unused font weights) are kept after their first online use.
          if (res.ok && url.pathname.startsWith(`${scopePath}assets/`)) {
            const copy = res.clone();
            caches.open(ASSETS).then((c) => c.put(request, copy));
          }
          return res;
        }),
    ),
  );
});
