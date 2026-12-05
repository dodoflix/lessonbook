/// <reference types="vitest/config" />
import babel from '@rolldown/plugin-babel';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages serves the app under /lessonbook/ (npm run build:pages); everywhere else it lives at the root.
const base = process.env.BASE_PATH || '/';

// Keep in sync with the page colours in src/ui/tokens.css and theme-color in index.html.
const LIGHT = '#FDF8F1';
const DARK = '#1C1812';

export default defineConfig({
  base,
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/apple-touch-icon.png', 'privacy/**', 'terms/**', 'legal.css'],
      manifest: {
        id: base,
        name: 'Lessonbook',
        short_name: 'Lessonbook',
        description: 'Offline-first lesson, student and payment tracker for teachers and tutors.',
        lang: 'en',
        start_url: base,
        scope: base,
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
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,wasm,woff2,png,svg,webmanifest}'],
        // Turkish + English need latin and latin-ext only; sqlite's own worker1/opfs-proxy files are unused (we ship db.worker).
        globIgnores: ['**/*{devanagari,vietnamese,cyrillic,greek}*.woff2', '**/sqlite3-opfs-async-proxy-*', '**/sqlite3-worker1-*'],
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        // Static legal pages are separate documents; Google OAuth/Drive are never intercepted (cross-origin, not in scope).
        navigateFallbackDenylist: [/\/(privacy|terms)(\/|$)/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  worker: { format: 'es' },
  optimizeDeps: { exclude: ['@sqlite.org/sqlite-wasm'] },
  build: { target: 'es2023' },
  test: {
    globals: true,
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: [],
  },
});
