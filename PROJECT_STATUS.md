# NoDrobe project status

_Last updated: 2026-12-08_

## Current phase

**Phase 2 (Database and authentication): complete and tested against a local Supabase stack.** The hosted project still needs to be linked: see *Pending*. Next: **Phase 3 (Digital wardrobe)**.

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

## Testing status

| Check | Result |
|---|---|
| `npm run typecheck` / `npm run lint` | ✅ pass |
| `npm test` | ✅ 40 tests in 8 files (adds Supabase config validation, auth schemas, auth error messages) |
| `npm run test:db` (local Supabase) | ✅ 19 tests: profile creation, built-in categories, custom categories private, cross-user read/update/delete blocked, inserts for others blocked, anon blocked, derived columns read-only, subcategory/category match, check constraints, foreign items in outfits blocked, wear history (counts, dedupe, undo recompute, laundry status optional, future dates, foreign items), calendar duplicate plans, storage folder isolation, private bucket, signed URLs, MIME restriction |
| `npm run build` | ✅ |
| Manual auth flow (local stack, iPhone-size viewport) | ✅ validation errors, create owner account → Home greets by name, sign out, wrong password message, sign in returns to previous screen, session survives reload, reset email (Mailpit) → new password → signed in |
| Hosted Supabase | ⏳ waiting for project credentials |
| Real iPhone | ⏳ after first Vercel deploy |
| End-to-end (Playwright) | ⏳ with Phase 3 |

## Known issues and limitations

- Wardrobe counts on headers show 0 until Phase 3 connects real data.
- Only the app shell works offline; data is online-only until Phase 8.
- Supabase's built-in email sender is heavily rate-limited (see DEPLOYMENT.md → Email delivery).

## Pending (next up)

1. **You**: create the Supabase project and add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to `.env.local`.
2. Link and push migrations (`npx supabase login`, `link`, `db push`). Login and link need you (browser and DB password).
3. Create the owner account on the hosted app, then turn off sign-ups.
4. Phase 3: add clothing (camera or library, crop, compression, upload), wardrobe grid, search, filters, sorting, item detail, edit and delete, favourites, laundry status.
