# NoDrobe architecture

## Goals that shape the design

1. **iPhone-first PWA.** Every screen is designed at 375 px first, inside Safari's standalone mode.
2. **Works without AI or paid APIs.** Recommendations are a deterministic, seeded, testable scoring engine.
3. **Private by default.** Supabase row-level security on every user table and private storage buckets with signed URLs.
4. **Business logic separate from UI.** Anything that can be a pure function lives in `src/features/*` or `src/utils/*` and is unit tested without React.

## Layers

```
pages/          screens: compose components, call feature hooks
  ↓
components/     presentational UI (design system + domain components)
  ↓
features/       domain logic and data hooks (TanStack Query) per domain
  ↓
services/       side-effect boundaries: Supabase client, image processing,
                recommendation engine, offline store (IndexedDB)
```

- **features/** holds pure logic (for example `calendar/calendarGrid.ts`), with query and mutation hooks added in Phase 2+. Pages never call Supabase directly.
- **services/recommendation** is a framework-free module: inputs are wardrobe items, history and options (including a seed); output is scored, explained outfits. That makes it fully unit testable.

## Key decisions

| Decision | Why |
|---|---|
| **React Router 7, data router, lazy routes** | Each screen is its own chunk. The service worker precaches all of them, so the app launches offline and stays small on first load. |
| **TanStack Query** for server state | Caching, deduplication, optimistic updates and retry without a hand-rolled store. Local UI state stays in components. |
| **Tailwind 4 with CSS-variable tokens** | Light and dark themes are one set of variables (`--c-*`) swapped by `data-theme` on `<html>`, so components never branch on theme. |
| **Theme on `data-theme`, not just the media query** | The user can override the system setting. An inline script in `index.html` applies the saved theme before first paint, so the screen never flashes the wrong theme. |
| **Native `<dialog>` for bottom sheets** | Focus trap, Escape and top-layer stacking come built in, with no modal library. |
| **Self-hosted variable fonts** | They work offline and make no third-party requests. Only Latin subsets are precached; other subsets load on demand through `unicode-range`. |
| **Service worker in "prompt" mode** | A new deployment never reloads the app under a half-filled form; the user taps Reload. |
| **No runtime caching of Supabase responses or photos in the service worker** | Private data is never cached by accident. Offline data is handled deliberately in IndexedDB in Phase 8, with sync status and conflict rules. |
| **Monday-first weeks** | Matches the user's locale (India/UK conventions). Configured in one constant. |
| **Photos processed on the device** | The phone crops, rotates and compresses each photo in a canvas before upload: a 1600 px detail image and a 480 px thumbnail, WebP where the browser can encode it, otherwise JPEG. A 4 MB camera photo becomes roughly 100–250 KB, uploads fast on mobile data, and EXIF metadata (including location) is dropped. |
| **Colour suggestion without AI** | The thumbnail's centre pixels are matched to the 16-colour palette in CIELAB space (perceptual distance) and counted. It is fast, free and private, and the user can always change it. |
| **Upload with real progress** | supabase-js has no progress callback, so uploads go to the Storage REST endpoint with XMLHttpRequest and the user's own access token. File names are unique per upload, so photos can be cached for a year without ever showing a stale image. |
| **Batched signed URLs** | Every photo requested in the same tick is signed in one `createSignedUrls` call (a grid of 40 photos costs one request). Links last an hour and are refreshed after 50 minutes. |
| **Wardrobe filtering on the client** | One personal wardrobe is at most a few hundred rows, so the list is fetched once and searched, filtered and sorted in memory: instant results, and it works the same once offline data arrives in Phase 8. Filter state lives in the URL, so Back from an item keeps your place. |
| **Outfits saved through one database function** | An outfit and its pieces are written by `save_outfit` in a single transaction, so a dropped connection can never leave an outfit with half its pieces. |
| **Flexible outfit roles** | Pieces have roles (top, bottom, footwear, outerwear, accessory, full outfit, extra), but the builder never forces a structure: any piece can go in any slot, accessories and extras are unlimited, and a full-outfit piece (e.g. traditional wear) replaces top and bottom. |
| **Search boxes keep their own text** | The list filters on what is typed immediately; the URL is updated after a short pause, only so Back restores the search. Writing every keystroke to the URL could drop characters when typing fast. |
| **Rule-based recommendations, no AI service** | Discover uses `services/recommendation`: pure functions, no network, no paid API. Each clothing type has a dressiness level (1 athletic to 5 formal) and a warmth level; colours have harmony rules (neutrals, one accent, monochrome, analogous, complementary) and known clashes. Outfits are sampled slot by slot (weighted by fit with what is already chosen), impossible ones are rejected (formal shoes with shorts, a belt without belt loops, dressiness more than 2.5 apart), and the rest are scored. |
| **Configurable scoring** | Score = weighted mean of occasion 25%, colour 25%, style 20%, category (pieces equally dressy) 15%, variety 15%, plus weather when chosen. Weights live in `DEFAULT_WEIGHTS` and can be overridden per call. The score breakdown is shown under "Why this outfit?". |
| **Seeded randomness** | A small seeded generator (mulberry32) drives every random choice, so the same inputs and seed always give the same outfit. Tests rely on this; Today's outfit uses a seed derived from the date. |
| **Avoiding repetition** | Every suggestion is logged in `recommendation_history`. Recently suggested and recently worn combinations, and pieces worn in the last few days or not washed since, score lower; regenerate never repeats a combination already shown in the session while others exist. "Ignore wear history" switches this off. |
| **Weather without an API key** | Weather is chosen by hand. The engine only needs a condition, so a forecast can be plugged in later through the `WeatherSource` interface. |
| **Plans can share a day** | Several plans per day are allowed (college, then dinner); the same outfit twice on one day is blocked by a unique constraint and checked in the form first. A plan needs an outfit or an event name, and keeps its event and notes if the outfit is deleted. |
| **Wishlist → wardrobe reuses the add flow** | "Add to my wardrobe" opens the normal Add clothing form prefilled from the entry (and can reuse its photo, re-processed into the item's own folder), so a bought piece is validated exactly like any other. The entry is then linked by `converted_item_id`; deleting either side never deletes the other. |
| **Statistics computed on the phone** | Usage statistics come from wear_history rows (one per piece per day) plus the cached wardrobe and outfits, computed in `features/statistics/usage.ts`. A personal history stays small, results are instant when the period changes, and the same code will work offline in Phase 8. |
| **Laundry is never automatic** | Wearing sets pieces to Worn (today only); nothing goes into the laundry unless the user says so. The reminder is an in-app note on Home, not a notification. |
| **Background removal (planned)** | Optional and on-device: a segmentation model runs in the browser, so photos never go to a third-party API. The original photo is always kept. |

## Design system

- **Palette:** chalk `#F6F4F0` background, paper `#FFFDF9` surfaces, oat `#E9E3D8` photo backing, stone `#8A857D` secondary text, charcoal `#2B2A28` text, true black for primary actions and selected states. Dark theme mirrors these roles.
- **Type:** Bodoni Moda (display: page titles, section titles, wordmark) with Hanken Grotesk (UI and body).
- **Signature detail:** large Bodoni page titles with a lookbook-style superscript count (for example "Wardrobe ⁴²").
- **Shape:** pill buttons and chips, 14 px photo radius, 28 px sheet radius. The radius varies with hierarchy on purpose.
- **Motion:** the bottom sheet slides up, and the Home greeting fades in once. `prefers-reduced-motion` turns animation off.
