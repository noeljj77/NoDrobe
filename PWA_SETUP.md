# PWA setup and iPhone installation

## Install on iPhone

1. Open NoDrobe's address (the Vercel URL) in **Safari**.
2. Tap **Share**. On recent iOS with the compact toolbar, tap **···** first.
3. Choose **Add to Home Screen** (scroll or tap *View More* if needed).
4. Keep **Open as Web App** switched on if shown, then tap **Add**.

NoDrobe then opens full screen from its own icon. The app includes this guide under Settings → Install on iPhone and detects when it's already installed.

> Only follow the steps above in Safari. NoDrobe's in-app guide detects other iOS browsers and asks you to switch to Safari.

## What's configured

- `manifest.webmanifest`: name/short name "NoDrobe", `display: standalone`, portrait, theme and background `#F6F4F0`, 64/192/512 icons plus a maskable icon.
- `apple-touch-icon` 180×180 (hanger mark on chalk), generated from `public/favicon.svg` with `npm run icons`.
- iOS meta tags: `apple-mobile-web-app-capable`, `apple-mobile-web-app-title`, `black-translucent` status bar. The app pads for the notch and Dynamic Island using `env(safe-area-inset-*)`.
- `viewport-fit=cover`. Form inputs are 16 px so iOS doesn't zoom in on focus.
- Service worker (Workbox) precaches the app shell: HTML, JS chunks for every screen, CSS, Latin font subsets and icons.
- Updates use "prompt" mode: a toast offers **Reload** when a new version is deployed.

## Offline behaviour (current)

| Works offline | Not yet |
|---|---|
| Launching the app and moving between all screens | Reading wardrobe data offline (Phase 8, IndexedDB) |
| Theme, calendar navigation, install guide | Queuing changes for later sync (Phase 8) |
| Offline indicator shown when the connection drops | |

Tested: in Chromium, the production build (`npm run preview`) was loaded, the preview server stopped, and a deep link (`/calendar`) was opened. It loaded from the service worker. This still needs re-testing on a real iPhone after the first Vercel deploy.

## Known iOS limitations

- Installing and service workers require **HTTPS**. Use the Vercel URL, not a LAN IP over HTTP.
- An installed web app has **its own storage**, separate from Safari: you sign in again inside the installed app.
- Web push notifications work only for installed apps (iOS 16.4+) and need explicit permission. NoDrobe's laundry reminders will be optional.
- iOS can evict website storage after long inactivity. Your wardrobe lives in Supabase, so local data is only a cache. Use Export (Phase 8) for independent backups.
- No background sync on iOS. Pending changes sync when the app is next opened online.
