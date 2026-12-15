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
| **No runtime caching of Supabase responses or photos in the service worker** | Private data is never cached by accident. Offline data is kept deliberately in IndexedDB instead (below). |
| **Offline data: the query cache, per user** | The TanStack Query cache for an allowlist of roots (clothing, categories, outfits, calendar, wishlist, settings, discover) is saved to IndexedDB (`nodrobe` database, `queries` store) one second after changes and when the app is hidden, and restored before the first screen renders (capped at 1.5 s). It's versioned and expires after 30 days. Signed photo links are never saved. Sign-out deletes the user's saved data, queue, drafts and thumbnails. |
| **Thumbnails only, within a budget** | Small thumbnails are kept as blobs (`photos` store) in a 100 MB least-recently-used budget; full-size photos are never stored, and detail screens fall back to the thumbnail offline. The user can turn this off or download all thumbnails in Settings → Offline & sync. |
| **Only quick changes work offline** | Laundry status, favourites, ratings and logging what was worn are applied to the screen at once and queued (`outbox` store). Adding or editing clothes, outfits, plans and wishlist entries needs a connection (photos, validation, related rows); their forms are kept as drafts (`drafts` store, including the chosen photo) so nothing typed is lost. |
| **Sync with compare-and-set** | Each queued field change records the value it started from. Syncing reads the server value: already the new value → done; still the starting value → updated with `.eq(field, from)`; anything else → a **conflict** shown for review (keep this phone's, or keep the other), never a silent overwrite. Wear logging goes through the existing RPCs, which already ignore repeats. Changes are sent in order, one sync at a time, including any queued during a run; a network error stops the run until the next `online` event. Data is refetched only once nothing is waiting, so server data can't replace queued changes on screen. |
| **Backups are plain files the user keeps** | Export reads the account (paged past PostgREST's 1000-row limit) into a versioned `nodrobe.json`, zipped with the photos via fflate. Restore validates with zod, plans the import as a pure function (new / already here / different per record), shows a preview, and writes in reference order. Different records are replaced only if the user chooses; nothing is deleted. A backup from another account gets ids derived from the account and original id (SHA-256), so re-importing is recognised. See BACKUP.md. |
| **Monday-first weeks** | Matches the user's locale (India/UK conventions). Configured in one constant. |
| **Photos processed on the device** | The phone crops, rotates and compresses each photo in a canvas before upload: a 1600 px detail image and a 480 px thumbnail, WebP where the browser can encode it, otherwise JPEG. A 4 MB camera photo becomes roughly 100–250 KB, uploads fast on mobile data, and EXIF metadata (including location) is dropped. |
| **Colour suggestion without AI** | The thumbnail's centre pixels are matched to the 32-colour palette in CIELAB space (perceptual distance) and counted. It is fast, free and private, and the user can always change it. |
| **Upload with real progress** | supabase-js has no progress callback, so uploads go to the Storage REST endpoint with XMLHttpRequest and the user's own access token. File names are unique per upload, so photos can be cached for a year without ever showing a stale image. |
| **Batched signed URLs** | Every photo requested in the same tick is signed in one `createSignedUrls` call (a grid of 40 photos costs one request). Links last an hour and are refreshed after 50 minutes. |
| **Wardrobe filtering on the client** | One personal wardrobe is at most a few hundred rows, so the list is fetched once and searched, filtered and sorted in memory: instant results, and it works the same offline. Filter state lives in the URL, so Back from an item keeps your place. |
| **Outfits saved through one database function** | An outfit and its pieces are written by `save_outfit` in a single transaction, so a dropped connection can never leave an outfit with half its pieces. |
| **Flexible outfit roles** | Pieces have roles (top, bottom, footwear, outerwear, accessory, full outfit, extra), but the builder never forces a structure: any piece can go in any slot, accessories and extras are unlimited, and a full-outfit piece (e.g. traditional wear) replaces top and bottom. |
| **Outfit editor on native scroll snapping** | Each slot is a `SwipeRow`: a CSS scroll-snap carousel, so momentum and rubber-banding are the phone's own, with no gesture library. The rules (what fits a row, shuffle, locks, starting rows) are pure functions in `features/outfits/studio.ts`; the starting rows are remembered per device in `localStorage`. |
| **Search boxes keep their own text** | The list filters on what is typed immediately; the URL is updated after a short pause or as soon as something is tapped, only so Back restores the search. Writing every keystroke to the URL could drop characters when typing fast. |
| **Forgiving search** | `utils/search.ts` matches words by their start, joins or splits hyphens and spaces (*tshirt* = *t-shirt*), ignores plurals, and knows a few groups of synonyms. Wardrobe and outfits share it. |
| **Back goes where you came from** | `useGoBack(fallback)` steps back through history, so scroll and filters are as you left them; a screen opened directly goes to its fallback. Saving or deleting steps back too instead of adding a page. |
| **Long lists grow as you scroll** | `useGrowingList` draws the first 40 tiles and adds more 1500 px before they're needed. How far a screen had grown is remembered per history entry, so Back still finds your place. |
| **Kept photos are bytes, and heal themselves** | Offline thumbnails are stored as an ArrayBuffer, not a Blob: iOS Safari can lose the file behind a stored Blob after the app closes. If a photo still won't load, `usePhotoUrl().recover()` drops the kept copy (or renews an expired link) and fetches it once more before the placeholder shows. |
| **Undo for quick changes** | `logWornToday` and `setLaundry` (`features/sync/changes.ts`) return a function that puts back exactly what they changed. Taking back a wear is its own queued change (`unwear`), so it works offline. |
| **No Realtime client** | supabase-js always imports its websocket client; a Vite alias swaps it for a small stand-in (`services/supabase/noRealtime.ts`). Remove the alias to use Realtime. |
| **Rule-based recommendations, no AI service** | Discover uses `services/recommendation`: pure functions, no network, no paid API. Each clothing type has a dressiness level (1 athletic to 5 formal) and a warmth level; colours have harmony rules (neutrals, one accent, monochrome, analogous, complementary) and known clashes. Outfits are sampled slot by slot (weighted by fit with what is already chosen), impossible ones are rejected (formal shoes with shorts, a belt without belt loops, dressiness more than 2.5 apart), and the rest are scored. |
| **Configurable scoring** | Score = weighted mean of occasion 25%, colour 25%, style 20%, category (pieces equally dressy) 15%, variety 15%, plus weather when chosen. Weights live in `DEFAULT_WEIGHTS` and can be overridden per call. The score breakdown is shown under "Why this outfit?". |
| **Seeded randomness** | A small seeded generator (mulberry32) drives every random choice, so the same inputs and seed always give the same outfit. Tests rely on this; Today's outfit uses a seed derived from the date. |
| **Avoiding repetition** | Every suggestion is logged in `recommendation_history`. Recently suggested and recently worn combinations, and pieces worn in the last few days or not washed since, score lower; regenerate never repeats a combination already shown in the session while others exist. "Ignore wear history" switches this off. |
| **Weather without an API key** | Weather is chosen by hand. The engine only needs a condition, so a forecast can be plugged in later through the `WeatherSource` interface. |
| **Plans can share a day** | Several plans per day are allowed (college, then dinner); the same outfit twice on one day is blocked by a unique constraint and checked in the form first. A plan needs an outfit or an event name, and keeps its event and notes if the outfit is deleted. |
| **Wishlist → wardrobe reuses the add flow** | "Add to my wardrobe" opens the normal Add clothing form prefilled from the entry (and can reuse its photo, re-processed into the item's own folder), so a bought piece is validated exactly like any other. The entry is then linked by `converted_item_id`; deleting either side never deletes the other. |
| **Statistics computed on the phone** | Usage statistics come from wear_history rows (one per piece per day) plus the cached wardrobe and outfits, computed in `features/statistics/usage.ts`. A personal history stays small, results are instant when the period changes, and the same code works offline. |
| **Laundry is never automatic** | Wearing sets pieces to Worn (today only); nothing goes into the laundry unless the user says so. The reminder is an in-app note on Home, not a notification. |
| **iPhone-style design** | iOS system colours (grouped grey `#F2F2F7` / true black in dark), SF Pro through the system font stack on Apple devices (Hanken Grotesk elsewhere), Bodoni kept only for the NoDrobe wordmark. `PageHeader` is an iOS navigation bar: a large title that, once scrolled under the translucent bar, shows small and centred. Grouped lists, segmented control, sheets and tab bar follow iOS proportions. |
| **Screen transitions** | `app/navTransitions.ts` turns on the View Transitions API for every navigation and tags its direction (`data-nav` on `<html>`): deeper screens slide in from the right, going back slides them away, tab switches cross-fade; the tab bar has its own transition name so it stays still. Browsers without the API, reduced-motion users and automated test runs (Playwright's Windows WebKit crashes on view transitions) get the instant change. |
| **Background removal on the phone** | Two small models on ONNX Runtime's WebAssembly backend (`onnxruntime-web`) in a Web Worker: U²-Net-p (~5 MB, Apache-2.0) finds roughly where the garment is, and MobileSAM (~25 MB with 16-bit weights, MIT) is pointed at it and gives four candidate outlines. `maskTools.chooseOutline` takes the candidate that agrees with the rough outline (plain backgrounds), or else the cleanest one (patterned bedsheets). Peak memory is ~330 MB; the models used before (RMBG-1.4 + SlimSAM) peaked at ~2.5 GB, which iPhones answer by closing the page. Each model is loaded, run once and released, photos wait their turn, and the worker is closed after every photo. Models (`public/models`) and runtime are served from our own site and cached by the service worker on first use, never precached. Photos never leave the phone. |
| **Adding never depends on it** | Saving works at any moment: a cut-out still being made is stopped and the original photo is saved. `crashGuard` keeps a note in `localStorage` while a cut-out runs; if the phone closed the app in the middle, the next photo isn't cut out automatically (a restored draft used to repeat the crash each time the form opened). Limits: 25 s for a stalled download, 40 s of work per photo, 90 s per upload, 3 s for reading a draft. Saving with something missing names the field and scrolls to it. |
| **Touch-up brush** | After a cut-out, *Touch up* opens a full-screen editor (`CutoutTouchUp`): paint with a finger to erase background the models kept or restore garment they dropped, with brush size and undo; two fingers zoom in. Erased parts show as a light checkerboard, clear against any garment. Saved cut-outs open in it too (from Edit): the outline travels inside the uncut original's file, after the picture (`outlineFile.ts`), so it is uploaded, backed up and deleted with it and hand edits are kept; a piece without one gets its cut-out made again first. It edits the outline at the model's size; the cut-out is composed again from it (`composeCutout`). |
| **Cleaning up the mask without AI** | `services/image/maskTools.ts` (pure, unit tested): short background gaps with garment on both sides are bridged (stripes the model reads as background), specks dropped, small enclosed holes filled. Tested against the real model on 10 garment colours × 6 backgrounds plus trousers and dresses (mean overlap with the true shape 99.6%; striped garments on dark backgrounds went from 71% to 98%). |
| **Straighten and centre** | The garment's tilt (within ±20°) is the angle whose upright box around it is smallest; it's turned upright and centred with a 7% margin (enlarged at most 1.8×). A garment cut off by the photo's edge is only centred. True perspective "flattening" isn't attempted: clothes have no reliable corners to correct from, and a wrong guess distorts the garment. |
| **Cut-out or original, the owner's choice** | Each side has a *Cut out / Original* switch. A cut-out is saved composited on the oat backing (WebP/JPEG like any photo) and its uncut original is stored too (`original_image_path`), so it can be switched back later from Edit. |
| **Optional back photo** | `back_image_path` / `back_thumbnail_path` (and `back_original_image_path`) on the item; the detail screen swipes between front and back (scroll snapping) with a Front/Back toggle. Grids and collages use the front. |

## Design system

- **Direction:** native iOS. Tokens live in `src/styles/index.css`; dark mirrors the same roles on true black.
- **Palette:** grouped background `#F2F2F7`, white cards (`bg-field`, grey inside sheets), photo tile `#ECEBE8` matching the cut-out backing, translucent grey fills for quiet buttons and search. Blue is for what can be tapped: `--c-ink` fills with white text, `--c-tint` colours text and icons.
- **Type:** Hanken Grotesk throughout; Bodoni Moda only in the wordmark.
- **Shape:** capsule buttons, chips, segmented controls and search; 20 px grouped lists.
- **Bars:** a floating capsule tab bar on phones (left rail on desktop); focused screens have *Cancel*, a centred title and at most one action.
- **Motion:** sheets slide up and can be dragged down to close; carousels use native scrolling. `prefers-reduced-motion` turns animation off.
