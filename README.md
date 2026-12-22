<div align="center">

<img src="public/pwa-192x192.png" width="88" height="88" alt="NoDrobe app icon" />

# NoDrobe

**Your wardrobe, figured out.**

A personal wardrobe and outfit planner for iPhone, built as an installable web app.<br />
Photograph your clothes, build outfits, get ideas made only from what you own, and plan what to wear.

[**Open the app →**](https://no-drobe.vercel.app)

![React 19](https://img.shields.io/badge/React-19-149eca?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20RLS-3ecf8e?logo=supabase&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-works%20offline-5a0fc8?logo=pwa&logoColor=white)
[![Checks](https://github.com/noeljj77/NoDrobe/actions/workflows/checks.yml/badge.svg?branch=main)](https://github.com/noeljj77/NoDrobe/actions/workflows/checks.yml)
![Tests](https://img.shields.io/badge/tests-unit%20·%20database%20·%20iPhone%20WebKit-2ea44f)

<br />

<img src="docs/screenshots/light-home.jpg" width="200" alt="Home: today's outfit, quick actions and what's coming up" />&nbsp;
<img src="docs/screenshots/light-wardrobe.jpg" width="200" alt="Wardrobe: every piece as a cut-out photo, with search and filters" />&nbsp;
<img src="docs/screenshots/light-outfit.jpg" width="200" alt="An outfit as a photo collage, with its pieces and rating" />&nbsp;
<img src="docs/screenshots/light-discover.jpg" width="200" alt="Discover: an outfit suggested from your own clothes, with a match score" />

</div>

## What it does

### 👕 A wardrobe that looks like a shop

- **Take a photo, get a cut-out.** The background is removed on the phone itself, with no paid API and no upload of the original to anyone. The garment is straightened and centred on a soft backing, and the original is kept.
- **Fix anything by hand.** Touch up the edges with a brush (with a size preview), rotate a finished cut-out to any angle, or crop and straighten the original.
- **Add several at once.** Pick up to 10 photos; backgrounds come off one by one while you give each piece its category. Its colour and name are already suggested.
- Front and back photos, 32 colours, brands, sizes, materials, custom clothing types, favourites, and search that understands "aqua" means turquoise.

### ✨ Outfits from what you actually own

- **Outfit studio.** Swipe through each slot (top, bottom, shoes, layers, accessories) to build a look, lock the pieces you like, and shuffle the rest.
- **Discover.** Suggestions by occasion, colour harmony, style or weather, each with a score and a plain-language reason. Swap any piece you don't like.
- **Today's outfit** on Home: your planned look, or a fresh suggestion that stays put for the day.

### 📅 Plan, wear, wash

- **Calendar** in month, week and list views for events and the outfits you've planned.
- **Wear tracking** with times worn, last worn and cost per wear, plus a laundry board with an optional reminder.
- **Pack for a trip.** Pick the dates and the occasion; each day gets an outfit, chosen to share pieces so you pack less, with a list to tick off.
- **Not worn lately.** Pieces that have been resting for 30, 60 or 90 days, so nothing is forgotten.

### 📊 And the rest

- **Wishlist** with photos, links, prices and priorities; a bought piece moves straight into the wardrobe.
- **Statistics:** wardrobe value, categories, colours, brands, most and least worn, and the combinations you repeat.
- **Works offline.** Everything you've opened is kept on the phone, changes made offline or on a weak signal sync by themselves later (with a review if they clash), and half-filled forms survive closing the app.
- **Your data stays yours.** Full backups (a .zip with photos) and spreadsheets, a checked restore that can also bring back missing photos, and a gentle monthly backup reminder.

<div align="center">

<img src="docs/screenshots/light-item.jpg" width="200" alt="A piece of clothing with its wear history and details" />&nbsp;
<img src="docs/screenshots/light-builder.jpg" width="200" alt="Outfit studio: swipe through each slot to build a look" />&nbsp;
<img src="docs/screenshots/light-trip.jpg" width="200" alt="Pack for a trip: a packing list and an outfit for each day" />&nbsp;
<img src="docs/screenshots/light-statistics.jpg" width="200" alt="Statistics: pieces, wardrobe value and categories" />

<sub>…and in dark mode</sub>

<img src="docs/screenshots/dark-home.jpg" width="200" alt="Home in dark mode" />&nbsp;
<img src="docs/screenshots/dark-wardrobe.jpg" width="200" alt="Wardrobe in dark mode" />&nbsp;
<img src="docs/screenshots/dark-outfit.jpg" width="200" alt="An outfit in dark mode" />&nbsp;
<img src="docs/screenshots/dark-discover.jpg" width="200" alt="Discover in dark mode" />

</div>

## Install it on your iPhone

1. Open **[no-drobe.vercel.app](https://no-drobe.vercel.app)** in **Safari**.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Open NoDrobe from the Home Screen. It runs full screen, like any other app.

There's also a guide inside the app (**Settings → Install on iPhone**). Details and limits are in [PWA_SETUP.md](PWA_SETUP.md).

## How it's built

| | |
|---|---|
| **App** | React 19, TypeScript (strict), Vite 8, Tailwind CSS 4, React Router 7, TanStack Query 5 (cache kept in IndexedDB), React Hook Form + Zod |
| **Backend** | Supabase: Postgres with row-level security on every table, Auth (email and Google), private photo storage |
| **Background removal** | U²-Net-p finds the garment and MobileSAM refines its outline, running in a Web Worker with ONNX Runtime (WebAssembly). Sized for iPhone memory; nothing leaves the phone |
| **Offline** | Workbox service worker, an outbox that queues changes and resolves conflicts, photos and drafts stored as bytes in IndexedDB |
| **Security** | Row-level security on every table, private photos behind short-lived links, and a strict Content-Security-Policy on the live site |
| **Suggestions** | A transparent scoring engine (occasion, colour harmony, style, weather, variety) that explains every pick |
| **Testing** | Vitest (unit and component), database tests against a local Supabase in Docker, Playwright journeys in iPhone WebKit, and tests of the production build offline and under the live security policy. GitHub Actions runs all of it on every push |
| **Hosting** | GitHub → Vercel |

Design notes: an iOS look (system colours, large collapsing titles, sheets, segmented controls), self-hosted fonts, light and dark themes, and touch targets checked at iPhone size. The reasoning behind the structure is in [ARCHITECTURE.md](ARCHITECTURE.md).

## Run it yourself

Needs **Node.js 20.19+ or 22.12+**.

```bash
npm install
cp .env.example .env.local   # add your Supabase URL and anon key
npm run dev                  # http://localhost:5173
```

Or run everything locally with no hosted project (needs Docker Desktop):

```bash
npx supabase start           # local Postgres, Auth, Storage and Mailpit
npm run dev:localdb          # http://localhost:5174, against the local stack
```

| Variable | Notes |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Anon (publishable) key. Safe in the browser only because every table uses row-level security. The app refuses to start if a service-role key is put here |
| `VITE_GOOGLE_SIGN_IN` | Optional. `true` shows "Continue with Google" once the provider is set up ([DEPLOYMENT.md](DEPLOYMENT.md#sign-in-with-google-optional)) |

<details>
<summary><b>All scripts</b></summary>

| Command | What it does |
|---|---|
| `npm run dev` | Dev server (service worker off in development) |
| `npm run dev:localdb` | Dev server on port 5174 against the local Supabase stack |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build, with the service worker |
| `npm run typecheck` / `npm run lint` | TypeScript / ESLint |
| `npm test` | Unit and component tests |
| `npm run test:db` | Database tests: row-level security, storage, wear tracking, constraints |
| `npm run test:e2e` | End-to-end journeys in iPhone WebKit: wardrobe, several at once, outfits, Discover, calendar, trips, wishlist, offline, backup and restore |
| `npm run test:pwa` | Opens the production build with no connection at all, and under the live site's security policy |
| `npm run screenshots` | Restores a backup into a local throwaway account and takes these README screenshots (`BACKUP=path/to/backup.zip`) |
| `npm run db:reset` / `npm run db:types` | Re-apply migrations / regenerate `src/types/database.ts` |
| `npm run icons` | Regenerate the app icons from `public/favicon.svg` |

</details>

<details>
<summary><b>Folder structure</b></summary>

```
src/
  app/            App root, router, providers (auth, theme, query, toasts)
  components/     Design system (common/) and screen pieces (wardrobe/, outfits/, calendar/…)
  features/       Logic per area (clothing, outfits, discover, trips, backup…), mostly framework-free and unit tested
  pages/          One folder per screen
  services/       Supabase, image processing and background removal, suggestions, offline, problem reports
  hooks/ utils/ constants/ styles/
supabase/         SQL migrations
tests/            db/ (database), e2e/ (Playwright journeys), pwa/ (production build), screenshots/
public/           Icons and the background-removal models
```

</details>

## Documentation

| | |
|---|---|
| [PROJECT_STATUS.md](PROJECT_STATUS.md) | What's done, change by change |
| [ARCHITECTURE.md](ARCHITECTURE.md) | How the app is put together, and why |
| [DATABASE.md](DATABASE.md) | Schema, security model, storage layout, migrations |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Supabase, Vercel and Google sign-in setup |
| [BACKUP.md](BACKUP.md) | Backing up and restoring |
| [PWA_SETUP.md](PWA_SETUP.md) | Installing on iPhone, offline behaviour and limits |
