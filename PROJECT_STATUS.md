# NoDrobe project status

_Last updated: 2026-12-25_

## Current phase

**Phase 9 (Polish and deployment): complete** (2026-12-10). All planned phases (0–9) are done. NoDrobe is live at https://no-drobe.vercel.app and installed on the owner's iPhone.

**Rough edges smoothed** (2026-12-25). The app was used impatiently, with odd input and by keyboard; the 16 high and medium problems found are fixed. No database change was needed.
- Outfit form: an unfinished outfit is kept on the phone (Back, Cancel by mistake, reload), and Cancel asks after any change, typed text included.
- Saving on a weak connection: reloading or trying again no longer makes a second piece, wishlist entry or outfit. A save that finishes after going back leaves you where you are. Connection errors are in plain words.
- Wearing: when every piece of an outfit is already logged for the day it says so, instead of claiming it was logged. Undo works again after a wear was taken out in the Calendar, and stays while it has the focus.
- Laundry: a double tap moves one piece, not the next one too.
- Text: `1499,50` is read as 1499.50, not 149,950; a tag over 24 characters is pointed out instead of cut (half an emoji couldn't be saved); Hindi searches match whole words; long links wrap.
- Photos: a damaged photo is explained, and *Add several* says how many were left out.
- Keyboard: the crop, rotate and touch-up screens hold the focus and close with Escape; fields scroll clear of the bars; after picking a piece or an outfit the focus is on it.
- Tests: `tests/e2e/rough-edges.spec.ts`.

**Version 1.1.0** (2026-12-23). Tagged `v1.1.0`: the fixes below; Settings → About shows v1.1.0.

**Full check and fixes** (2026-12-22). No database change was needed.
- Restoring: no longer stops when an outfit was planned again for the same day; *Add missing photos* fills in photos an earlier restore couldn't.
- Statistics read every wear (the server returns at most 1,000 rows at a time).
- Saving: when only the server's reply is lost, the piece keeps its photo, and trying again doesn't add it twice. Trying to save a plan again doesn't make a second outfit.
- Sync: a laundry change made after a wear is sent after it; waiting changes are tried again by themselves after a weak signal; opening the app after a minute away refreshes it.
- "Today" moves on at midnight on every screen (`useToday`).
- Backups: cancelling the save, or missing photos, no longer counts as a backup; the .zip is built piece by piece to use less memory.
- Signing out also clears the trip, today's outfit and waiting problem reports from the phone.
- A Content-Security-Policy on the live site (`vercel.json`); `vite preview` applies it too, so `npm run test:pwa` runs under it.
- GitHub Actions run every check on each push (`.github/workflows/checks.yml`). Vercel publishes without waiting for them.

**Version 1.0.0** (2026-12-17). First release, tagged `v1.0.0`; Settings → About shows v1.0.0.

**Outfits before any shoes** (2026-12-17). Someone who hasn't added shoes yet now gets outfit ideas on Home, Discover and trips (with a note to add shoes), instead of "Add some footwear" everywhere. Once any shoes are in the wardrobe they're required again, and "All your footwear is in the laundry" reads correctly.

**README and screenshots** (2026-12-17). The README is rewritten for the GitHub page: what the app does, screenshots in light and dark, install steps, stack, setup. `npm run screenshots` (with `BACKUP=…zip`) restores a backup into a throwaway account on the local stack and takes the README screenshots at iPhone size (`docs/screenshots/`), so they can be retaken any time without touching the hosted project. `docs/social-preview.png` (1280×640) is the image for GitHub's social preview. Backup files (`nodrobe-backup-*.zip`) are git-ignored.

**Design pass and clean-up** (2026-12-17). Every screen checked at iPhone size in light and dark (contrast, tap sizes, overflow). Home drops *Recently added* (the Wardrobe tab already shows newest first); shorter captions on *Not worn lately* and the backup note; the Wishlist summary no longer counts unpriced entries; the reminder links on Home are full-height tap targets; trip days list their pieces as plain text. Trips wear a top at most twice and bottoms at most three times.

**Pack for a trip** (2026-12-17). *Discover → suitcase icon* (*/trip*): pick the dates (up to 21 days), the main occasion and the weather. Each day gets an outfit from clean clothes, built to share pieces: a day takes only pieces already packed, or adds new tops, or anything, whichever is within 6 points of the best. Shows "N pieces for N days", a packing list to tick off, and the outfits day by day; any day can get *Another* outfit or a different occasion. The trip and ticks are kept on the phone.

**Not worn lately** (2026-12-17). Home shows pieces not worn for 60+ days (longest first, "4 months"); *See all* opens */not-worn* with 30 / 60 / 90 days. Pieces never worn count from when they were added; pieces in the laundry are left out.

**Backup reminder** (2026-12-17). A finished full backup is noted in the account (`application_settings` key `backup.last`), so every device knows. Home shows a quiet note when the last backup is 30+ days old (or, never backed up, two weeks after the first piece was added); "Remind me next week" puts it off for 7 days on that device. *Export & backup* shows "Last backup: …".

**Add several at once** (2026-12-17). *Add clothing → Add several at once* (or */wardrobe/batch*): choose up to 10 photos. Each is framed at 3:4 straight away, then backgrounds are removed one at a time while the owner goes through them; tapping a photo opens the usual Add screen with the cut-out, colour and suggested name ready, and saving goes straight on to the next. Waiting photos are kept on the phone (as Add-clothing drafts), survive closing the app, and show on Wardrobe as "N photos waiting to be added". Forms now also keep the last few keystrokes when closed mid-typing.

**Problem reports** (2026-12-17, approved by the owner, hosted migration `20261217100000_problem_reports`). When something fails (a crash, a screen that won't load, an upload, a photo, the touch-up, a cut-out, saving, syncing), the app notes the area, the error message and a few facts (sizes, how far an upload got) in the owner's own `problem_reports` table. Never photos or wardrobe contents; links lose their tokens, emails are removed. Kept on the phone until it can be sent, each problem once per session. *Settings → Problem reports* shows exactly what was noted, with *Clear all*.

**Fix: saving stalled after rotating on iPhone** (2026-12-16, reported by the owner). Editing a saved photo builds the new upload from the downloaded one, and iPhone Safari can lose the data behind a downloaded Blob, so that upload stalled partway ("Uploading… 59%") and timed out. Downloaded photos are now copied into memory as bytes, every upload reads its photo first (failing at once with a clear message instead of stalling), and drafts keep their photos as bytes too. Also fixed: a name brought back from a draft was replaced by the suggested name. E2E tests rotate and save a saved cut-out, and reopen a half-added piece and save it.

**Rotate a finished cut-out** (2026-12-16, asked for by the owner): *Rotate* under a cut-out turns the garment on its backing (fine slider ±45° plus 90° turns, a level guide), keeping touch-ups. The turn is saved inside the original's file (outline footer `NDOUTLN2`), so editing and later touch-ups keep it. *Crop & rotate* is now for original photos; straightening there can zoom back out, and uncovered corners are white.

**Straighten and reframe photos** (2026-12-15, asked for by the owner): the crop screen has a *Straighten* slider (±45° in half degrees, tap the angle to level it) beside the 90° button, and zooms in just enough that no empty corner shows. *Crop & rotate* under each photo on Add and Edit opens the crop screen again: a new photo from the whole picture it was cropped from, a saved one from itself, keeping its cut-out choice.

**Brand and size up front** (2026-12-15, asked for by the owner): on Add and Edit, Brand and Size sit under Name with the main details instead of inside *More details*.

**Brush preview in touch-up** (2026-12-15, asked for by the owner): moving the brush slider shows the brush on the photo at its real size, fading out a moment after you let go.

**Fix: black touch-up screen on iPhone** (2026-12-15, reported by the owner). iPhones cap the memory all canvases share; every photo, cut-out and touch-up left about 17 scratch canvases for the garbage collector, so after a few photos the touch-up canvas came back blank. Scratch canvases are now emptied as soon as each step finishes, the touch-up hands its canvas back on close, and if a canvas still can't be had it says so instead of showing black. The E2E photo test checks no canvas is left holding memory. A follow-up the same day: the owner's iPhone still showed black, so the photo is now sized by measuring the free space (a ResizeObserver) rather than by CSS sizing rules that real iPhone Safari could resolve to nothing; the E2E test checks the photo fills the space at its own shape.

**Shades row** (2026-12-15, asked for by the owner): Light grey, Charcoal, Khaki, Coral, Maroon, Magenta, Dark green and Royal blue as a fourth row; Sky blue is now called Light blue, and Maroon is its own colour rather than Burgundy. Search understands colour phrases (*dark grey* finds charcoal, *dark blue* finds navy).

**Eight more colours** (2026-12-15, asked for by the owner): Rust, Peach, Mustard, Mint, Turquoise, Teal, Sky blue and Lavender, as a third row wherever colours are picked. Photos are matched to them, words like *aqua*, *lilac* or *terracotta* map onto them, Discover knows how they pair, and search finds them by either name. Pieces saved before keep their colour.

**Fix: grey wardrobe tiles after reopening the app** (2026-12-15, reported by the owner). On iPhone, Safari can lose the file behind a photo copy kept in IndexedDB once the app is closed; the tile then gave up and showed the grey placeholder, while the detail screen (full photo from the server) still worked. Copies are now stored as bytes, and a tile whose copy won't open fetches the photo again. Also: changes queued within the same millisecond (a wear and its undo) now keep their order after a restart. An E2E test breaks a kept copy and reopens the app.

**After launch: whole-app test and tidy-up** (2026-12-14). Every screen was used like an owner would, with a realistic local wardrobe (46 pieces, 13 outfits, three months of wear), in light and dark, at 320, 393 and 1280 px, and with an empty account.

Bugs fixed:
- Calendar: while another month was on screen, the panel below claimed nothing was planned for the selected day.
- Signing out on one device signed out all of them; it now affects only that device.
- Search missed close spellings: *tshirt*, *t shirt* and *t-shirt*, singular and plural, and common synonyms now match.
- Back went to a fixed screen and lost your place. It now returns to the screen you came from (scroll, filters, and a search typed a moment before).
- Cancel on an edited piece or wishlist item threw changes away without asking.
- A new outfit opened on random, sometimes photo-less pieces; it now opens on a combination that goes together.
- Wrapped button text and overlapping colour swatches on small phones; low-contrast small text in both themes.

Easier to use:
- **Home** leads with the outfit *planned* for today (or a suggestion, with *Another*), *Wear today* in one tap, then four shortcuts.
- **Undo** on the message after logging a wear or changing laundry, also offline.
- **Discover** opens on a suggestion and updates as soon as you pick an occasion, colour, style or weather. Each piece has its own swap button; rarely used settings moved to a sheet.
- Bigger buttons on messages (*Undo*, *Add another*), visible slider tracks on the photo screens.
- The same card lists on every screen; plan buttons, photo slots, statistics and forms tidied up.

Faster: first download about 13 KB gzipped smaller (Supabase's unused live-update client left out), tab screens load ahead in the background, photos already seen appear at once, and typing a search no longer redraws every tile. Long lists draw as you scroll: with 400 pieces the Wardrobe tab opens in about 80 ms instead of 460 ms (production build, on a PC).

**After launch: background removal and back photos** (2026-12-11, on branch `photos-wip` until the owner approves the hosted migration):
- **Background removal on the phone**: after cropping, U²-Net-p + MobileSAM (WebAssembly, in a worker; ~30 MB of models downloaded once, then cached) cut the garment out; the mask is cleaned up (stripes bridged, specks dropped, holes filled), the garment straightened (up to ±20°) and centred on the oat backing. A *Cut out / Original* switch per photo; the uncut original is stored so a saved cut-out can be switched back from Edit. Older pieces can be cut out from Edit. Offline the first time, an error or over 40 s: the plain photo stays, with a calm note.
- **Patterned bedsheets**: benchmarked on 4 decorated-sheet prints × 10 garment colours: mean overlap 96.5%; plain backgrounds 98.8%, dresses 98.7%, trousers 94.8%. Clean on the owner's real photo down to 20% brightness. A **touch-up brush** (erase / restore, brush size, undo) fixes anything left by hand.
- **iPhone fix** (2026-12-12): adding a piece failed on the owner's iPhone. The previous models needed ~2.5 GB, so the phone closed the page, and the restored draft started the same work again. Replaced with light models (~330 MB, ~8 s per photo on a PC), saving no longer waits for anything, and a crash is never repeated automatically. Checked with the real models in WebKit; a check on the real iPhone is pending.
- **Back photo crop screen fixed** (2026-12-12): with the form already on the page, the crop screen stretched to the whole form and the page's bars covered it, so *Use photo* was out of reach (also when replacing a photo, editing, and in the wishlist). It now sits on top of everything; the E2E test checks it fills exactly the screen.
- **iPhone-style interface** (2026-12-12): iOS blue for actions, grouped lists with coloured icons, switches, capsule segmented controls and search fields, a floating tab bar, text *Cancel* in a centred title bar, and sheets that drag down to close. Checked in light and dark on every main screen (iPhone-size WebKit); the drag and swipe gestures were tested with real touch events in Chromium. Not yet tried on the owner's iPhone.
- **Touch-up that shows, on saved pieces too** (2026-12-12): erased parts only got darker, so on a black garment erasing looked like it did nothing. They now turn into a light checkerboard, two fingers zoom in (up to 6×), and a saved cut-out has *Touch up* in Edit. The outline is kept inside the uncut original's file, so hand edits carry on from where they were left; pieces saved earlier get their cut-out made again first.
- **Quality checked** with the real model: 10 garment colours (white, black, navy, red, beige, grey, olive, pink, yellow, stripes) × 6 backgrounds (white, light, dark, wood, checked sheet, floor) plus trousers and dresses: mean overlap 99.6%, no case under 96%; tilt corrected to within 0.3° for shirts.
- **Optional back photo** on Add and Edit, shown on the detail screen with a swipe and a Front/Back toggle. Removing it deletes its files.
- **Migration** `20261211100000_item_back_photo` (back photo, back thumbnail, originals; length checks; column grants). Applied locally; **hosted needs the owner's approval**.
- **Backups**: format version 2 with the new photos (version 1 still restores). Offline thumbnails include back photos.
- **iPhone-style design**: iOS colours and type, large titles collapsing into a translucent navigation bar, grouped lists, iOS segmented control and sheets; screens slide in and back like iOS, tabs cross-fade (reduced motion respected).

Phase 9:
- **Offline launch of the production build** tested (service worker + saved data, full reload with no connection). It found and fixed a real bug: a reload within a second of opening a screen could drop that screen's saved data (e.g. clothing types), leaving the Wardrobe on placeholders offline. Saves now also happen when the page is left, clothing types load at start, and an app opened offline pauses its requests instead of trying them.
- **Deployed** on Vercel at **https://no-drobe.vercel.app** (2026-12-10), connected to the hosted Supabase project; Supabase Site URL and Redirect URLs point at it. (Per-deployment `*-no-l.vercel.app` links sit behind Vercel's login; always use the address above.)
- **Sign in with Google: live and verified** (2026-12-10). "Continue with Google" (Supabase OAuth, `VITE_GOOGLE_SIGN_IN=true` in Vercel) signs in the existing owner account; Supabase linked the Google identity to it by email even with new sign-ups off (the user now lists both email and google providers). Any other Google account gets a clear message. Setup steps: DEPLOYMENT.md → Sign in with Google.
- **Vercel config fixed**: `vercel.json` wasn't valid JSON (an unescaped `.` in the rewrite), so Vercel would have refused it on the first deploy. Fixed and checked (app paths go to `index.html`, files are served as files); built assets now get a one-year immutable cache.
- **Performance**: first load is about 188 KB gzipped of JavaScript (React, router, Supabase, TanStack Query), then everything comes from the service worker. Screens, backup (zip) and charts load on demand.

## Completed

### Phase 0: inspection and planning
- Empty repo confirmed; toolchain Node 22.14, npm 11.6, git 2.41, Docker Desktop 29. No GitHub CLI.

### Phase 1: foundation
- Vite 8 + React 19 + TS 6 + Tailwind 4, design system, app shell, bottom navigation (left rail on desktop), code-split routes, working month calendar, theme selection, iPhone install guide, PWA manifest, icons, service worker, Vercel config. See git history for details.

### Phase 2: database and authentication
- **Schema** (5 migrations): profiles, two-level category tree (6 built-in categories, 38 subcategories, user-extensible), clothing_items, outfits, outfit_items, outfit_calendar, wear_history, recommendation_history, wishlist_items, application_settings. Constraints, indexes, timestamps. See DATABASE.md.
- **Security**: RLS on all tables, ownership checks on cross-table references, no anon access, column-level grants, private helper schema.
- **Consistency in the DB**: wear_count and last_worn_on derived by trigger; transactional `mark_items_worn` and `mark_outfit_worn` RPCs (de-duplicated per day; laundry status changed only when requested); category and subcategory validation.
- **Storage**: private `wardrobe` bucket (10 MB, JPEG, PNG or WebP), per-user folder policies, signed URLs only.
- **Auth UI**: sign in, owner account creation (with email-confirmation state), forgot password, set new password from the email link (implicit flow, so links work when opened in Safari from the installed app), sign out, persistent sessions, splash while restoring the session, protected routes that return you to where you were, friendly error messages.
- **Config safety**: missing Supabase settings show a setup screen; a service-role or secret key in the browser config is refused.
- Profile name in the Home greeting; Account section in Settings.
- Local stack: `supabase/config.jsonc` on ports 553xx (realtime, edge functions and analytics disabled); `npm run dev:localdb`.

### Phase 3: digital wardrobe
- **Add clothing**: camera or photo library → full-screen crop (4:5 frame, pinch or slider zoom, 90° turns and a Straighten slider) → details. Only category, type and name are required; brand and size sit beside them, the rest under *More details*.
- **On-device photo pipeline**: EXIF-aware decode, crop and rotate at a capped working size (safe for iPhone memory), 1600 px detail + 480 px thumbnail, WebP with JPEG fallback, metadata stripped. Upload progress is shown in the save button; partial uploads are cleaned up on failure.
- **Colour suggestion** from the photo (32-colour palette since 2026-12-15, perceptual CIELAB matching) and an automatic name such as *Navy shirt* until you type your own.
- **Wardrobe grid**: private thumbnails via batched signed URLs, favourite marker, laundry dot (items in the laundry are dimmed), loading skeletons, empty and no-results states.
- **Search** across name, brand, colours, material, pattern, size, notes, category, type and tags (ignores case and accents; every word must match).
- **Filter & sort sheet**: sort (recent, oldest, A–Z, most/least worn, recently worn, category), favourites, laundry status, type, colour, brand, occasion, style, season, with a live result count. Filters live in the URL.
- **Item detail**: laundry status control, *Wore it today* (one wear per day, sets status to Worn), times worn, last worn, cost per wear, all details, outfits that use the item.
- **Edit** every field, replace or remove the photo. **Delete** with a confirmation that explains which outfits and planned days are affected; photos are removed from storage.
- **Favourites and laundry** update instantly (optimistic, rolled back if the save fails).
- **Clothing types**: add, rename and delete your own types (Settings → Clothing types, or *New type* in the form). Duplicate names are caught; a type still in use can't be deleted.
- **Home dashboard** from real records: pieces, outfits, favourites, clean, in laundry, recently added, recently worn, quick actions.
- Prices are shown in rupees (₹, Indian digit grouping); a currency setting is planned for Phase 9.
- Startup bundle trimmed by about 23 KB (gzipped) by removing Zod from the config check.

### Phase 4: Outfit Studio
- **Builder** (`/outfits/new`, redesigned 2026-12-12): the outfit lies top to toe, one swipeable row per slot, already filled in. Swipe a row to change the piece, tap the piece to browse all, lock it and *Shuffle* the rest, take rows out or add outerwear, accessories or any piece. New outfits start with the rows used last time on that device. Name, occasion, style, rating and favourite are one list below. A full-outfit piece (e.g. traditional wear) stands in for top and bottom. Nothing is mandatory except one piece.
- **Preview**: a live collage of the real photos (up to 6) and the outfit's colour palette.
- **Swap any piece** in place without rebuilding. The picker opens on the matching section but can show the whole wardrobe; pieces already in the outfit are ticked, items in the laundry are marked.
- **Details**: name (suggested from colours and occasion, e.g. *Navy & white casual*), occasion, style, 1–5 star rating, favourite, free-form tags, notes.
- **Outfits screen**: collage cards, search across outfits *and their pieces*, quick favourite and occasion chips, filter & sort sheet (newest, oldest, rating, A–Z; occasion, style, favourites). Filters live in the URL.
- **Outfit detail**: *Wear this today* (logs every piece, sets them to Worn, warns if a piece is in the laundry), times worn and last worn, tap-to-rate, favourite, pieces linking to their items, tags, notes, created date.
- **Duplicate** (with an *Edit copy* shortcut), **edit**, and **delete** (explains that planned calendar days keep their entry).
- **Elsewhere**: *Create an outfit with this* on every item; Home's *Recently worn* shows outfits; *Create outfit* quick action opens the builder.
- **Database**: `save_outfit` saves an outfit and its pieces in one transaction (see DATABASE.md).
- **Fixes**: search boxes no longer drop characters when typing fast; bottom sheets no longer close themselves when reopened quickly.

### Phase 5: Discover
- **Recommendation engine** (`src/services/recommendation`): rule-based and deterministic, no AI service or API key. Seeded randomness, so tests are exact.
- **Suggest by**: Surprise me, Occasion (10), Colour (neutral, one accent, monochrome, analogous, complementary, and/or *build around* any of the 16 colours), Style (9) or Weather (hot, warm, mild, cold, rainy; uses seasons and material).
- **Rules**: dressiness per clothing type, impossible pairings rejected (formal shoes with shorts, hoodie with suit trousers, a belt on joggers), belt matches leather shoes, outerwear when it is cold or rainy and never when hot, laundry respected.
- **Score** out of 100 from occasion 25%, colour 25%, style 20%, category 15%, variety 15% (+ weather), configurable in code. Shown with a plain explanation and a breakdown under *Why this outfit?*. Honest notes when the wardrobe can only get close (e.g. no formal pieces), when a piece has been worn since its last wash, or when the combination is already saved.
- **Actions**: regenerate (never repeats what was just shown), swap top, bottom, shoes, outerwear (or add it) or accessories, save to My Outfits with a suggested name, favourite, wear it today.
- **Variety**: every suggestion is recorded; recently suggested or worn combinations and recently worn pieces score lower. *Ignore wear history* turns this off. *Recent suggestions* lists past ideas to bring back; history can be cleared.
- **Shortfalls** are explained (no footwear yet / all bottoms in the laundry / nothing suits this occasion); *Allow partial outfits* builds what's possible.
- **Home**: *Today's outfit*, one pick per day that stays the same all day; tap to open it in Discover.

### Phase 6: Calendar and usage
- **Calendar**: Month view with a photo of the planned (or worn) outfit on each day, Week view (a row per day), List view (upcoming, and past plans on request). Today is marked; the chosen day and view are kept in the URL.
- **Planning**: pick a day, choose a saved outfit or *Generate one* (Discover engine, for the chosen occasion; saved as an outfit with the plan), event name, occasion, notes. The same outfit twice on one day is blocked; other plans that day are shown. *Plan this outfit* on every outfit, *Plan again* on every plan.
- **Managing plans**: edit, remove (confirmed), wear today or log a past plan as worn, view past plans. Deleting an outfit keeps the plan's event and notes.
- **Wear history**: each day shows what was worn (outfits and single pieces); log an outfit worn on any past day; remove a wrong entry (counts and last-worn dates are recalculated). Logging an earlier day doesn't change laundry status.
- **Laundry**: a Laundry screen (Home → More) with pieces in the laundry and worn since washing, per-piece Clean / Laundry, and *All washed* / *All to laundry*. Optional in-app reminder in Settings (3, 5, 8 or 12 pieces), dismissible for the day; no notifications.
- **Usage statistics** (Home → Statistics): 30 days / 3 months / 12 months / all time; days logged and per week, share of the wardrobe worn, most worn, least worn, never worn, most worn combinations, favourite outfits, and days logged per month.
- **Home**: *Coming up* shows plans for the next two weeks.
- **Fixes**: dates now always use the phone's local day (four places used UTC, which was a day behind before 5:30 am in India); suggested outfit names are made unique.

### Phase 8: Offline and data management
- **Offline reading**: the wardrobe, outfits, calendar, wishlist, laundry, settings and statistics data is kept on the phone (IndexedDB, per user, 30 days) and restored before the first screen, so everything already opened works without a connection. Photo **thumbnails** are kept too (100 MB budget, least recently used removed first); full-size photos never are, and detail screens fall back to the thumbnail.
- **Quick changes offline**: laundry status, favourites, ratings and logging what was worn show at once and are queued, then synced when the connection returns (also on start, on return to the app, and right after each change when online).
- **Conflicts**: each queued change remembers the value it started from; if it was changed on another device meanwhile, it isn't overwritten but shown under **Settings → Offline & sync** to keep this phone's version or the other.
- **Sync status**: a banner for offline / waiting to sync / couldn't sync (tap to review); Settings shows what's waiting, space used, a thumbnails switch, *Save all thumbnails now*, and *Clear data saved on this phone*. Signing out with unsynced changes asks first; sign-out removes everything kept for that user.
- **Unfinished forms are kept**: add and edit clothing (including the chosen photo), wishlist entries and calendar plans survive closing the app, with *Start over*. Saving them needs a connection and says so. A screen never opened before shows a calm "isn't on this phone yet" message offline.
- **Export & backup** (Settings): backup with photos (.zip), without photos (.json), or CSV spreadsheets (clothing, outfits, wishlist, calendar plans, wear history).
- **Restore**: validated file, repeated records refused, preview of new / already here / different per section; changed records kept unless the user chooses the backup's version; nothing deleted; another account's backup gets stable derived ids and re-uploaded photos. See BACKUP.md.
- No database migrations in this phase.

### Phase 7: Wishlist and analytics
- **Wishlist** (Home → Wishlist): entries with an optional photo (a shop screenshot works), name, link, approximate price, priority, category and type, colour, brand and notes. Grid with price and brand or shop; Wanted and Bought tabs; total of wanted prices. Links without https:// are fixed automatically; only web links are accepted.
- **Buying**: *Mark as bought* offers *Add to wardrobe*; the Add clothing form opens filled in (name, category, type, colour, brand, price, purchase date, notes) and can reuse the wishlist photo. The entry then shows *View in wardrobe*. *Not bought after all* moves it back.
- **Statistics** now has two tabs. **Wardrobe**: pieces, wardrobe value from recorded prices (and how many have none), average price, outfits; pieces by category and by main colour; brands by pieces and amount spent; outfits created per month. **Wearing** (period filter): everything from Phase 6 plus most worn categories.
- **Migration** `20261210100000_wishlist_thumbnails`: wishlist photo thumbnails, and purchase dates only on bought entries.

## Testing status

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | ✅ pass |
| `npm test` | ✅ 241 tests in 33 files (adds offline storage: per-user cache, versions and expiry, thumbnail budget, sign-out cleanup; sync queue: merging, undo cancels, order, stop on lost connection, single run, changes queued mid-sync, conflicts kept until decided, retry and discard; form drafts; backup: validation, repeated ids, import planning for same and other accounts, re-import recognised, conflicts, wear dedupe; CSV quoting and formula safety; plus adds wishlist form rules, links, sorting, totals and wardrobe prefill; wardrobe statistics: value, categories, colours, merged brands, outfit trend; plus adds plan rules: duplicates, busy days, day summaries, upcoming/past, validation, day labels; laundry grouping and reminder; usage statistics: ranges, most/least/never worn, combinations, favourites, monthly buckets; plus adds the recommendation engine: determinism, colour pairs and harmonies, impossible combinations, occasion, weather, laundry, colour anchoring, repetition, history, partial outfits, piece swaps, explanations; Discover URL state and daily seed) |
| `npm run test:db` (local Supabase) | ✅ 30 tests: wishlist privacy, link and purchase-date rules, linking to (and surviving deletion of) the wardrobe piece, wishlist photo folders; per-user settings (private, only the value can change, key format), recommendation history (record and link to saved outfit, private, only the link can change, clearing removes only your own), save_outfit (create with palette, update replaces pieces, rejects empty/repeated/foreign items without leaving anything behind, can't touch another user's outfit), profile creation, built-in categories, custom categories private, cross-user read/update/delete blocked, inserts for others blocked, anon blocked, derived columns read-only, subcategory/category match, check constraints, foreign items in outfits blocked, wear history (counts, dedupe, undo recompute, laundry status optional, future dates, foreign items), calendar duplicate plans, storage folder isolation, private bucket, signed URLs, MIME restriction |
| `npm run build` | ✅ |
| Manual auth flow (local stack, iPhone-size viewport) | ✅ validation errors, create owner account → Home greets by name, sign out, wrong password message, sign in returns to previous screen, session survives reload, reset email (Mailpit) → new password → signed in |
| Hosted Supabase | ✅ linked; 7 migrations applied (wishlist_thumbnails added 2026-12-09: thumbnail column, update grant, purchase-date check; save_outfit added 2026-12-09: security invoker, callable by signed-in users only); verified: 10 tables all with RLS, 37 table policies, 6 + 38 categories, private wardrobe bucket + 4 policies, RPCs, sign-up trigger; security advisor: no issues; anon REST access refused (401) |
| Google sign-in (production) | ✅ owner signs in with Google; identity linked to the existing account |
| Real iPhone (owner's device, installed from Safari) | ✅ 2026-12-10: everything works, as reported by the owner |
| `npm run test:pwa` (production build + service worker, iPhone 15 on WebKit) | ✅ opens with no connection after a full reload, shows the saved wardrobe, opens screens never visited (precached), queues a change and syncs it on reconnect |
| `npm run test:e2e` (Playwright, iPhone 15 on WebKit, local stack) | ✅ 9 journeys. Offline: connection cut → favourite, wear and laundry queued → editing waits for a connection → unopened screen explained → changed on another device → reconnect syncs, conflict kept → keep this phone's. Backup: backup with photos → non-backup file refused → another account → preview → restore (photos re-uploaded, wear counts rebuilt) → same file again: nothing to add. Wishlist: add with photo → invalid link rejected → list with price and priority → edit price → mark bought → add to wardrobe with the wishlist photo → linked → wardrobe statistics → remove entry, piece stays. Wardrobe: sign in → add with photo → crop → colour and name suggested → search → wear → edit → delete → photos removed. Outfits: swipe each row → shuffle and lock → browse → remove and add rows → name suggested → rate → save → wear (all pieces Worn) → duplicate → delete copy → swap the top → search by piece → delete. Discover: Today's outfit from Home → occasion → explanation → swap shoes only → save → wear → all bottoms in laundry explained → partial outfit. Calendar: plan tomorrow with event and occasion → duplicate blocked → Coming up on Home → list view → edit → log worn today → statistics → all to laundry → all washed → remove wear → remove plan. Phase 8: 6 consecutive full passes, including on a cold dev server. |
| Manual offline and backup check (iPhone-size viewport, light and dark) | ✅ offline banner, queued favourite/laundry/wear synced on reconnect, conflict review and keep the other, wishlist draft restored after reload and Start over, backup .zip (16 photos) round trip, restore preview with a missing plan and a changed piece |
| Manual wishlist and statistics check (iPhone-size viewport) | ✅ add with photo, list and Bought tab, detail, mark bought, move into the wardrobe with the wishlist photo, Wardrobe and Wearing statistics |
| Manual calendar check (iPhone-size viewport) | ✅ month thumbnails, week and list views, plan with a saved or generated outfit, duplicate and busy-day notes, Coming up, laundry screen and bulk actions, reminder on and off, statistics with seeded history |
| Manual Discover check (iPhone-size viewport) | ✅ generate, regenerate, swap, explanation, occasion and colour modes, save with suggested name, favourite, wear, history, Today's outfit on Home |
| Manual outfit check (iPhone-size viewport) | ✅ builder with real photos, fast slot filling, swap, tags, save, list, detail, wear, rate, duplicate, edit, delete, Home and item links |
| Manual wardrobe check (iPhone-size viewport) | ✅ add, crop, grid, search, filter sheet, detail, wear logging, edit, delete, clothing types, Home stats |

## Known issues and limitations

- HEIC photos open only where the browser can decode them (Safari on iPhone can; some desktop browsers can't, and show a friendly error).
- "Recently worn" on Home shows single pieces until an outfit has been worn.
- Discover's options (accessories, partial outfits, ignore history) are remembered on the device only; scoring weights are set in code, not in Settings.
- Typing a search and opening a result within about 0.3 s may not keep that last search when you go Back.
- The main bundle (React, router, Supabase) is about 201 KB gzipped; Vite's 500 KB warning refers to the uncompressed size. Supabase's unused realtime client is part of it.
- Offline, only quick changes are queued; adding or editing needs a connection (drafts are kept). Discover suggestions need fresh data.
- In the dev server (no service worker) a screen never opened before can't load offline; the production build precaches every screen.
- A backup without photos restored into another account has no pictures.
- Supabase's built-in email sender is heavily rate-limited (see DEPLOYMENT.md → Email delivery).

## Pending (next up)

1. Owner approval to apply migration `20261211100000_item_back_photo` to hosted Supabase, then merge `photos-wip` into `main` (Vercel deploys it).
2. Try background removal on the real iPhone (first download ~45 MB on Wi-Fi; speed on the phone) and check the new screen transitions there (they can't be tested in automation).
3. Optional: drop Supabase's unused realtime client from the bundle (about 25–30 KB gzipped).
