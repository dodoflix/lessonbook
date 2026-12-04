#!/usr/bin/env node
// Static server for a production build under the GitHub Pages base path (default /lessonbook/), used by the e2e suite.
//   node scripts/serve-dist.mjs [dir=dist-e2e] [port=4173]      env: DIST, PORT, BASE
// - SPA fallback to index.html for extension-less paths (like Pages' 404.html trick, but real);
//   directory paths (/privacy/) serve their own index.html.
// - Correct MIME for .wasm / .webmanifest, no HTTP caching (the service worker is the cache under test).
// - Test hook: a cookie `e2e-sw-bump=<n>` appends `// bump:<n>` to sw.js, so a test can publish "a new deploy"
//   (byte-different worker, same precache) for exactly one browser context.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';

const dir = resolve(process.argv[2] ?? process.env.DIST ?? 'dist-e2e');
const port = Number(process.argv[3] ?? process.env.PORT ?? 4173);
const base = `/${(process.env.BASE ?? '/lessonbook/').replace(/^\/+|\/+$/g, '')}/`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

const cookie = (req, name) => req.headers.cookie?.split(/;\s*/).map((c) => c.split('=')).find(([k]) => k === name)?.[1];

function send(req, res, file, status = 200) {
  const headers = { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache, no-store' };
  if (file.endsWith(`${sep}sw.js`)) {
    headers['Service-Worker-Allowed'] = base;
    const bump = cookie(req, 'e2e-sw-bump');
    if (bump) {
      res.writeHead(status, headers);
      createReadStream(file).on('end', () => res.end(`\n// bump:${bump}\n`)).pipe(res, { end: false });
      return;
    }
  }
  headers['Content-Length'] = statSync(file).size;
  res.writeHead(status, headers);
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).pipe(res);
}

createServer((req, res) => {
  const { pathname } = new URL(req.url ?? '/', 'http://x');
  if (pathname === '/') {
    res.writeHead(302, { Location: base });
    return res.end();
  }
  if (!pathname.startsWith(base)) {
    res.writeHead(404);
    return res.end('Not found');
  }
  const rel = normalize(decodeURIComponent(pathname.slice(base.length)));
  const file = join(dir, rel);
  if (!file.startsWith(dir)) {
    res.writeHead(403);
    return res.end();
  }
  if (existsSync(file)) {
    const st = statSync(file);
    if (st.isFile()) return send(req, res, file);
    if (st.isDirectory() && existsSync(join(file, 'index.html'))) {
      if (!pathname.endsWith('/')) {
        res.writeHead(301, { Location: `${pathname}/` });
        return res.end();
      }
      return send(req, res, join(file, 'index.html'));
    }
  }
  // A missing file with an extension is a real 404 (so a broken asset URL cannot hide behind index.html).
  if (extname(rel)) {
    res.writeHead(404);
    return res.end('Not found');
  }
  send(req, res, join(dir, 'index.html'));
}).listen(port, () => console.log(`serving ${dir} at http://localhost:${port}${base}`));
