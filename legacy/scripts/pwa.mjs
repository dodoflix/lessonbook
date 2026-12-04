// Post-export PWA step (run after `expo export --platform web`, with the same EXPO_BASE_URL):
// writes dist/manifest.webmanifest, adds the manifest/icon tags to dist/index.html and writes dist/sw.js with the precache list.
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const dist = 'dist';
const base = `/${(process.env.EXPO_BASE_URL ?? '').replace(/^\/+|\/+$/g, '')}`.replace(/^\/$/, '');
const scope = `${base}/`;
const LIGHT = '#FAF7F2'; // theme.ts bg
const DARK = '#1C1B1F';

writeFileSync(
  join(dist, 'manifest.webmanifest'),
  JSON.stringify({
    id: scope,
    name: 'Lessonbook',
    short_name: 'Lessonbook',
    description: 'Offline-first lesson, student and payment tracker for teachers and tutors.',
    lang: 'en',
    start_url: scope,
    scope,
    display: 'standalone',
    orientation: 'any',
    background_color: LIGHT,
    theme_color: LIGHT,
    categories: ['education', 'productivity'],
    icons: [
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }),
);

const replaceOnce = (html, from, to) => {
  if (!html.includes(from)) throw new Error(`index.html: "${from}" not found; the Expo HTML template changed`);
  return html.replace(from, to);
};
const indexPath = join(dist, 'index.html');
let html = readFileSync(indexPath, 'utf8');
html = replaceOnce(html, 'shrink-to-fit=no"', 'shrink-to-fit=no, viewport-fit=cover"');
html = replaceOnce(
  html,
  `<meta name="theme-color" content="${LIGHT}">`,
  `<meta name="theme-color" content="${LIGHT}" media="(prefers-color-scheme: light)"><meta name="theme-color" content="${DARK}" media="(prefers-color-scheme: dark)">`,
);
html = replaceOnce(
  html,
  '</head>',
  [
    `<link rel="manifest" href="${scope}manifest.webmanifest">`,
    `<link rel="apple-touch-icon" href="${scope}icons/apple-touch-icon.png">`,
    '<meta name="mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-capable" content="yes">',
    '<meta name="apple-mobile-web-app-title" content="Lessonbook">',
    '<meta name="apple-mobile-web-app-status-bar-style" content="default">',
    '</head>',
  ].join(''),
);
writeFileSync(indexPath, html);

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
// Fonts the app actually loads (src/app/_layout.tsx); the other weights bundled by the font packages are cached when first used.
const USED_FONT = /(Baloo2_(600SemiBold|700Bold)|Nunito_(500Medium|500Medium_Italic|700Bold))\.[0-9a-f]+\.ttf$/;
const skip = /^(sw\.js|404\.html|_redirects|metadata\.json|\.nojekyll)$/;
const files = walk(dist).map((f) => relative(dist, f).split(sep).join('/')).filter((f) => !skip.test(f) && (!f.endsWith('.ttf') || USED_FONT.test(f)));
// Content-hashed build output is immutable; everything else is refetched whenever its bytes change.
const hashed = (f) => f.startsWith('_expo/static/') || f.startsWith('assets/');
const assets = files.filter(hashed);
const shell = files.filter((f) => !hashed(f));
const digest = createHash('md5').update(assets.join('\0'));
for (const f of shell) digest.update(f).update(readFileSync(join(dist, f)));
const id = digest.digest('hex').slice(0, 10);

writeFileSync(join(dist, 'sw.js'), readFileSync('scripts/sw.js', 'utf8').replace('__PRECACHE__', JSON.stringify({ id, shell, assets })));
console.log(`pwa: scope ${scope}, ${shell.length} shell + ${assets.length} asset files, build ${id}`);
