# NoDrobe project status

_Last updated: 2026-12-08_

## Current phase

**Phase 1 (Foundation): complete.** Next: **Phase 2 (Database and authentication)**, which needs a Supabase project (see Pending).

## Completed

### Phase 0: inspection and planning
- Empty repository confirmed. Toolchain: Node 22.14, npm 11.6, git 2.41. No GitHub CLI.
- Architecture and design direction recorded in ARCHITECTURE.md.

### Phase 1: foundation
- Vite 8 + React 19 + TypeScript 6 (strict) + Tailwind 4, ESLint, Vitest
- Design tokens (light and dark), self-hosted Bodoni Moda + Hanken Grotesk
- Components: Button/ButtonLink, IconButton/IconLink, PageHeader, SectionHeader, EmptyState, Chip/ChipRow, SegmentedControl, Skeleton/Spinner, BottomSheet, ListRow/ListGroup, ErrorBoundary/CrashScreen
- App shell: fixed bottom tab bar (left rail at ≥1024 px), safe-area handling, offline indicator, scroll restoration, route error screen, 404
- Code-split routes: Home, Wardrobe, Outfits, Discover, Calendar, Wishlist, Statistics, Settings, Install guide
- Working features: time-of-day greeting and date; wardrobe section chips; month calendar (Monday-first, today marker, selection, month navigation, "Today" shortcut); theme selection (light/dark/system, persisted, updates `theme-color`); iPhone install guide (detects installed state and non-Safari iOS browsers)
- PWA: manifest, hanger icon set (apple-touch, maskable), iOS meta tags, Workbox precache of the app shell, update prompt, offline-ready toast
- vercel.json (SPA rewrites, SW cache headers, security headers)

## Testing status

| Check | Result |
|---|---|
| `npm run typecheck` | ✅ passes |
| `npm run lint` | ✅ passes, 0 warnings |
| `npm test` | ✅ 28 tests in 6 files (greeting/date, theme, platform detection, calendar grid, components, navigation) |
| `npm run build` | ✅ passes; 38 precache entries (~560 KB) |
| Manual, Chromium at 375×812 (light and dark) | ✅ all screens, theme switch, no horizontal overflow |
| Manual, desktop 1280×800 | ✅ left rail navigation, capped content width |
| Offline launch (production build, server stopped, deep link) | ✅ in Chromium |
| Real iPhone (Safari, install, safe areas, offline) | ⏳ pending first Vercel deploy |
| End-to-end (Playwright) | ⏳ added with Phase 2–3 user journeys |

## Known issues and limitations

- Wardrobe counts on headers show 0 until real data exists (Phase 2–3).
- Offline: only the app shell works offline; data is online-only until Phase 8.
- Not yet verified on a physical iPhone.

## Pending (next up)

**Phase 2 needs from you:** a Supabase project (free tier is enough). Provide the Project URL and anon key in `.env.local`. Never share the service-role key.

- [ ] Supabase client and env validation
- [ ] SQL migrations: profiles, categories (seeded tree), clothing_items, outfits, outfit_items, outfit_calendar, wear_history, recommendation_history, wishlist, application_settings
- [ ] RLS policies on all user tables; private `clothing-images` and `wishlist-images` buckets with owner-only policies
- [ ] Email/password auth: sign in, owner sign-up, password reset, logout, protected routes
- [ ] DATABASE.md
