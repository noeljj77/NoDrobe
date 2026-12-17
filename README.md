# NoDrobe

**Your wardrobe, figured out.**

NoDrobe is a personal digital wardrobe and outfit planner, built as a Progressive Web App and designed first for iPhone (installed from Safari). Photograph your clothes, organise them, build outfits, get suggestions made only from what you own, plan what to wear, and track what you actually wear.

> Status: **Phase 2 (database and authentication) complete.** See [PROJECT_STATUS.md](PROJECT_STATUS.md) for what works today and what's next.

## Features

| Area | Status |
|---|---|
| App shell, navigation, design system, light/dark theme (iPhone-style since 2026-12-11: iOS colours, SF Pro, collapsing large titles, sliding screen transitions) | ✅ Phase 1 |
| Installable PWA, offline app shell, iPhone install guide | ✅ Phase 1 |
| Month calendar (navigation, today, date selection) | ✅ Phase 1 |
| Supabase auth (sign in, owner account, password reset), database, row-level security, private photo storage | ✅ Phase 2 |
| Digital wardrobe: camera/library photos, crop, compression, colour suggestion, search, filters, sorting, favourites, laundry status, custom clothing types, real Home dashboard | ✅ Phase 3 |
| Outfit Studio: visual builder with photo collage, swap any piece, ratings, favourites, tags, search, filters, duplicate, wear an outfit | ✅ Phase 4 |
| Discover: outfit ideas from your own clothes by occasion, colour, style or weather, with a score and plain explanation; swap any piece, save, wear; today's planned or suggested outfit on Home | ✅ Phase 5 |
| Calendar (month, week, list) to plan outfits for events, wear history, laundry with an optional reminder, usage statistics | ✅ Phase 6 |
| Wishlist (photo, link, price, priority) that moves bought pieces into the wardrobe; wardrobe statistics (value, categories, colours, brands, outfit trend) | ✅ Phase 7 |
| Offline: browse what's loaded (with photo thumbnails), quick changes queued and synced with conflict review, unfinished forms kept; export (backup .zip with photos, JSON, CSV spreadsheets) and checked restore | ✅ Phase 8 |
| Sign in with Google, deployment on Vercel (https://no-drobe.vercel.app), tested on a real iPhone | ✅ Phase 9 |
| Background removal on the phone (U²-Net-p + MobileSAM, no paid API, works on patterned bedsheets, touch-up brush, also for saved pieces): garment cut out, straightened and centred on the oat backing, original kept; optional back photo with a Front/Back swipe | ✅ After launch |
| Add several clothes at once (backgrounds removed in turn), pack for a trip (outfits per day that share pieces, with a packing list), not-worn-lately list, monthly backup reminder, in-app problem reports | ✅ 2026-12-17 |

## Tech stack

- **Frontend:** React 19, Vite 8, TypeScript 6 (strict), Tailwind CSS 4, React Router 7, TanStack Query 5, Lucide icons, Sonner toasts, date-fns
- **Backend:** Supabase: Postgres, Auth, Storage, Row Level Security
- **PWA:** vite-plugin-pwa (Workbox `generateSW`), web app manifest, iOS meta tags
- **Forms:** React Hook Form + Zod
- **Testing:** Vitest + Testing Library (unit/component), Vitest integration tests against a local Supabase stack (Docker); Playwright end-to-end tests arrive with Phase 3 user journeys
- **Hosting:** GitHub → Vercel

Fonts (Bodoni Moda and Hanken Grotesk) are self-hosted through Fontsource, so they work offline and make no third-party requests.

## Folder structure

```
src/
  app/            App root, router, providers (theme, query, toasts)
  components/
    common/       Design-system components (Button, PageHeader, EmptyState, BottomSheet…)
    layout/       AppShell, BottomNav, offline indicator, SW update prompt
    calendar/     Calendar UI
  features/       Business logic per domain, framework-free and unit tested
  pages/          One folder per screen
  hooks/          Reusable React hooks
  services/       Supabase, image, recommendation, offline services (Phase 2+)
  constants/      Navigation, categories
  utils/          Pure helpers (theme, greeting, platform detection)
  styles/         Tailwind entry and design tokens
public/           Icons, favicon
supabase/         SQL migrations and seed (Phase 2)
```

See [ARCHITECTURE.md](ARCHITECTURE.md) for the reasoning behind this layout.

## Getting started

Requires **Node.js 20.19+ or 22.12+** (developed on Node 22).

```bash
npm install
cp .env.example .env.local   # then fill in your Supabase URL and anon key
npm run dev                  # http://localhost:5173
```

Or run everything locally, with no hosted project (needs Docker Desktop):

```bash
npx supabase start           # local Postgres, Auth, Storage, Mailpit
npm run dev:localdb          # http://localhost:5174 against the local stack
```

To open the dev server on your iPhone, connect it to the same Wi-Fi and visit `http://<your-laptop-ip>:5173`. Installing to the Home Screen and the service worker both need HTTPS, so test those on the Vercel deployment. Plain-HTTP LAN addresses don't qualify.

### Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server (service worker disabled in dev) |
| `npm run build` | Type-check and build for production into `dist/` |
| `npm run preview` | Serve the production build locally, with the service worker |
| `npm run typecheck` | TypeScript only |
| `npm run lint` | ESLint |
| `npm test` | Run unit and component tests once |
| `npm run test:watch` | Tests in watch mode |
| `npm run icons` | Regenerate PWA icons from `public/favicon.svg` |
| `npm run dev:localdb` | Dev server (port 5174) against the local Supabase stack |
| `npm run test:db` | Database integration tests (needs `npx supabase start`) |
| `npm run test:e2e` | End-to-end everyday, wardrobe, outfit, Discover, calendar and wishlist journeys in iPhone WebKit (needs `npx supabase start`) |
| `npm run db:reset` | Re-apply all migrations to the local database |
| `npm run db:types` | Regenerate `src/types/database.ts` from the local schema |

## Environment variables

See [.env.example](.env.example).

| Variable | Needed from | Notes |
|---|---|---|
| `VITE_SUPABASE_URL` | Phase 2 | Supabase project URL |
| `VITE_SUPABASE_ANON_KEY` | Phase 2 | Anon (or publishable) key. Safe in the browser only because every table uses row-level security |
| `VITE_GOOGLE_SIGN_IN` | Phase 9, optional | `true` shows "Continue with Google"; set it only after the Google provider is configured ([DEPLOYMENT.md](DEPLOYMENT.md#sign-in-with-google-optional)) |

If either is missing, the app shows a "Connect NoDrobe to Supabase" screen instead of pretending to work. If a service-role or secret key is put here by mistake, the app refuses to start.

The Supabase **service-role key must never** be placed in any `VITE_` variable or frontend code.

## Supabase setup, migrations and storage

See [DEPLOYMENT.md](DEPLOYMENT.md#2-supabase-backend) for creating the hosted project, and [DATABASE.md](DATABASE.md) for the schema, security model, storage layout and migration commands.

## Running tests

```bash
npm test             # unit + component tests (no backend needed)
npx supabase start   # once, needs Docker Desktop
npm run test:db      # RLS, storage, wear-tracking and constraint tests against the local stack
npm run test:e2e     # Playwright, iPhone 15 profile on WebKit: wardrobe, outfits, Discover, calendar, wishlist, offline and backup journeys
npm run test:pwa     # the production build with its service worker: opening the app with no connection at all
```

## Backups

Supabase alone isn't a complete backup. Use **Settings → Export & backup** regularly; see [BACKUP.md](BACKUP.md) for the routine and how restoring works.

## Deployment

See [DEPLOYMENT.md](DEPLOYMENT.md).

## Installing on iPhone

Open the deployed site in **Safari** → tap **Share** → **Add to Home Screen** → **Add**. The app also has an in-app guide (Settings → Install on iPhone). Details and limitations are in [PWA_SETUP.md](PWA_SETUP.md).
