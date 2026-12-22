/// <reference types="vitest/config" />
import { readFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

// Light theme background — also used for the iOS splash/background colour.
const BACKGROUND = '#F2F2F7'

// `vite preview` applies the live site's security policy (plus the local Supabase), so tests run under it.
const vercel = JSON.parse(readFileSync(new URL('./vercel.json', import.meta.url), 'utf8')) as { headers: { headers: { key: string; value: string }[] }[] }
const policy = vercel.headers
  .flatMap((rule) => rule.headers)
  .find((h) => h.key === 'Content-Security-Policy')!
  .value.replaceAll('https://*.supabase.co', 'https://*.supabase.co http://127.0.0.1:* http://localhost:*')

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      // "prompt": a new service worker waits until the user chooses to reload,
      // so an update never interrupts a half-filled form.
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        id: '/',
        name: 'NoDrobe',
        short_name: 'NoDrobe',
        description: 'Your wardrobe, figured out.',
        lang: 'en',
        start_url: '/',
        scope: '/',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: BACKGROUND,
        background_color: BACKGROUND,
        categories: ['lifestyle', 'productivity'],
        icons: [
          { src: '/pwa-64x64.png', sizes: '64x64', type: 'image/png' },
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // Precache only the app shell (code, styles, fonts, icons).
        // Supabase API responses and private photos are deliberately NOT cached
        // by the service worker; offline data is handled explicitly in IndexedDB (Phase 8).
        globPatterns: ['**/*.{js,css,html,svg,png,ico,woff2}'],
        // Only precache Latin font subsets; others load on demand via unicode-range.
        globIgnores: [
          '**/*-{cyrillic,cyrillic-ext,greek,greek-ext,vietnamese,math,symbols}-*.woff2',
          // Background removal is fetched the first time it's used, never at install.
          '**/backgroundRemoval.worker-*.js',
        ],
        runtimeCaching: [
          {
            // Background-removal code, ONNX Runtime and models (~44 MB): kept after first use so it
            // works offline later. Hashed or versioned names, so a cached copy is never stale.
            urlPattern: ({ url, sameOrigin }) =>
              sameOrigin && /^\/(assets\/(backgroundRemoval\.worker|ort-wasm)|models\/)[^/]*$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'nodrobe-cutout',
              expiration: { maxEntries: 8, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/auth\/v1\//],
        cleanupOutdatedCaches: true,
      },
      devOptions: { enabled: false },
    }),
  ],
  // The background-removal worker imports ONNX Runtime, which needs ES module workers.
  worker: { format: 'es' },
  define: {
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '0.0.0'),
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@supabase/realtime-js': fileURLToPath(new URL('./src/services/supabase/noRealtime.ts', import.meta.url)),
    },
  },
  server: { port: 5173, host: true },
  preview: { port: 4173, host: true, headers: { 'Content-Security-Policy': policy } },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    css: false,
  },
})
