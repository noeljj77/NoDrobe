# NoDrobe database

Supabase Postgres 17. Schema, security and reference data are defined entirely by the SQL migrations in [`supabase/migrations`](supabase/migrations), applied in filename order:

| Migration | Contents |
|---|---|
| `…100000_core_schema.sql` | Enums, tables, constraints, indexes, `updated_at` triggers, profile creation on sign-up |
| `…100100_seed_categories.sql` | Built-in category tree (6 categories, 38 subcategories) |
| `…100200_security.sql` | Privileges, Row Level Security policies, ownership helpers |
| `…100300_wear_tracking.sql` | Derived wear statistics, `mark_items_worn` / `mark_outfit_worn` |
| `20261209100000_save_outfit.sql` | `save_outfit`: create/update an outfit and its pieces in one transaction |
| `…100400_storage.sql` | Private `wardrobe` photo bucket and its policies |

Never edit an applied migration. Add a new one: `npx supabase migration new <name>`.

## Relationships

```
auth.users ─1:1─ profiles
     │
     ├─< clothing_items >── clothing_categories (category, subcategory)
     │        │   ▲                 ▲ (parent_id: two-level tree;
     │        │   │                 │  user_id NULL = built-in)
     │        │   └──< outfit_items >── outfits ──< outfit_calendar
     │        │                           │
     │        └──< wear_history >─────────┘ (outfit_id optional)
     │
     ├─< recommendation_history ── saved_outfit_id → outfits
     ├─< wishlist_items ── category_id, converted_item_id → clothing_items
     └─< application_settings (user_id, setting_key) → jsonb
```

## Tables

| Table | Purpose | Notes |
|---|---|---|
| `profiles` | Display name per user | Created by trigger when a user signs up (`display_name` from sign-up metadata) |
| `clothing_categories` | Category → subcategory tree | `user_id IS NULL` = built-in, readable by all; users can add their own. Max two levels (trigger). Unique slug per (user, parent) |
| `clothing_items` | The wardrobe | `seasons`, `occasions`, `style_tags` are `text[]` (GIN indexed). `laundry_status` enum: `clean`, `worn`, `in_laundry`. `wear_count`, `last_worn_on` are **derived** (see below). Photos (all optional text paths, at most 300 characters, under `{user_id}/items/{id}/`): front `image_path` + `thumbnail_path`, optional back `back_image_path` + `back_thumbnail_path`, and, when the background was removed on the phone, the uncut `original_image_path` / `back_original_image_path` (the file also carries the garment's outline after the picture) |
| `outfits` | Saved outfits | `rating` 1–5, `tags` and `colour_palette` arrays, `source`: `manual` or `generated` |
| `outfit_items` | Items in an outfit + role | Roles: `top`, `bottom`, `footwear`, `outerwear`, `accessory`, `full_body`, `other`. Multiple items may share a role (layering, several accessories). An item appears once per outfit |
| `outfit_calendar` | Planned outfits per date | Same outfit can't be planned twice on one day. Plans survive outfit deletion (`outfit_id` set null) |
| `wear_history` | One row per item per day worn | `worn_on` is the user's **local** date (sent by the client). Unique `(clothing_item_id, worn_on)` prevents accidental duplicates |
| `recommendation_history` | Every generated combination | `combination_key` = sorted item ids joined by `+`; used for repetition avoidance and the Recent suggestions list. `saved_outfit_id` is set when a suggestion is saved. Clients may only change `saved_outfit_id`. |
| `wishlist_items` | Things to buy | `product_url` must be http(s). Optional photo + `thumbnail_path` under `{user_id}/wishlist/{id}/`. `purchased_at` only when `purchase_status = purchased`. `converted_item_id` links to the wardrobe item created on purchase |
| `problem_reports` | What went wrong in the app, so faults on the phone can be found | `area`, `message` (≤500), `detail` (≤4000), `app_version`, `device`. Own rows only: insert, read, delete (no update). A trigger keeps the newest 200 per user. Never photos or wardrobe contents |
| `application_settings` | Per-user preferences | Primary key `(user_id, setting_key)`, value `jsonb`. Clients can only change `setting_value`, so the app updates and inserts on first use. Keys in use: `laundry.reminder` = `{enabled, threshold}` |

### Changes from the original brief's suggested schema

- `season` → `seasons text[]` (a piece can suit several seasons).
- `last_worn_at timestamptz` → `last_worn_on date`, and `wear_history.worn_at` → `worn_on date`. Wearing is a calendar-day event; dates avoid timezone bugs around midnight.
- `wishlist` → `wishlist_items`, with `category_id` (FK) instead of free text, plus `colour`, `purchased_at`, `converted_item_id`.
- Added `thumbnail_path` (fast grids), an optional back photo and the uncut originals of cut-out photos (migration `20261211100000_item_back_photo`), `outfits.tags`, `outfits.colour_palette`, `outfits.source`, `outfit_items.position`, `recommendation_history.item_ids` and `score`.
- Jackets and Coats live under **Outerwear** only, so filters are unambiguous.

## Deletion behaviour

| When you delete… | Then… |
|---|---|
| A user | Everything they own is deleted (cascade from `auth.users`). |
| A clothing item | Its `outfit_items` rows and `wear_history` rows are deleted. **The app must show this before confirming** (it explains which outfits use the item). |
| An outfit | Its `outfit_items` are deleted. Calendar plans, wear history and recommendation records keep their rows with `outfit_id` set to null. |
| A category | Blocked while any item uses it (`on delete restrict`). Custom subcategories are removed with their custom parent. |
| A wardrobe item created from a wishlist entry | The wishlist entry stays; `converted_item_id` becomes null. |

Photos in Storage are not removed by database cascades. The app deletes an item's photos (front, back and originals) after the row is deleted, and a replaced side's old files after the row points at the new ones.

## Consistency rules enforced in the database

- Logging a wear for an earlier day doesn't change laundry status (the app only passes `set_status = worn` for today), so a wash since then is kept. Removing a day from wear history deletes its rows and the trigger recomputes counts.
- `wear_count` and `last_worn_on` are recomputed by a trigger whenever `wear_history` changes, so they can't drift. Clients have **no** `UPDATE` privilege on these columns.
- `mark_items_worn(item_ids, worn_on, outfit_id?, set_status?)` records a wear in one transaction. It skips duplicates for that day, rejects future dates and other users' items, and changes laundry status only when asked. It returns the number of new history rows.
- `mark_outfit_worn(outfit_id, worn_on, set_status?)` does the same for a saved outfit.
- `save_outfit(outfit_id | null, name, items, …)` creates an outfit (id null) or updates one, and replaces its pieces, in **one transaction**, so an outfit is never left half-saved. `items` is a JSON list of `{item_id, role}`; order becomes `position`. It rejects empty outfits, more than 20 pieces, repeated pieces and anything not yours, and derives `colour_palette` from the pieces' main colours. It runs as the caller (`security invoker`), so all row-level security still applies.
- A clothing item's `category_id` must be top-level and its `subcategory_id` must belong to it (trigger).
- Text length, price ≥ 0, rating 1–5, URL scheme and array size limits are `CHECK` constraints.

## Security model

- **RLS is enabled on every table.** Every policy is scoped to `auth.uid()`.
- Writes that reference another user-owned row are checked too. You can't add someone else's item to your outfit, log wear for it, or plan their outfit, even with its UUID.
- The `anon` role (signed out) has **no** table privileges. `authenticated` gets only the privileges each table needs, with column-level `UPDATE` grants (for example, `user_id` can never be changed).
- Helper functions live in a `private` schema that the Data API doesn't expose. `SECURITY DEFINER` is used only for the profile-creation and wear-stats triggers, with `search_path` pinned.

## Storage

- One **private** bucket, `wardrobe`. Max 10 MB per file, JPEG, PNG or WebP only.
- Object paths start with the owner's user id: `{user_id}/items/{item_id}/{file}`, `{user_id}/wishlist/{entry_id}/{file}`.
- Policies allow select, insert, update and delete only under your own `{user_id}/` folder.
- The app shows photos through short-lived **signed URLs**. Public URLs return an error.
- Each item stores two files, `{version}.webp` (detail, up to 1600 px) and `{version}-thumb.webp` (grid, up to 480 px); JPEG where the browser cannot encode WebP. A new photo gets a new `{version}`, so the old files are removed only after the row points at the new ones. Deleting an item removes both files; a failed save removes anything already uploaded.

## Custom clothing types

Users add their own subcategories ("types") under any built-in category from Settings → Clothing types, or with **New type** in the add/edit form. They are rows in `clothing_categories` with `user_id` set. The slug is derived from the name, so "Kurta sets" and "kurta  SETS" count as the same name. A type that clothes still use cannot be deleted (`on delete restrict`); the app explains this before trying.

## Local development

Requires Docker Desktop.

```bash
npx supabase start          # local stack on ports 55321 (API), 55322 (DB), 55323 (Studio), 55324 (Mailpit)
npm run dev:localdb         # app on http://localhost:5174 against the local stack
npm run test:db             # 19 integration tests: RLS, storage, wear tracking, constraints
npm run db:reset            # re-apply all migrations to a fresh local database
npm run db:types            # regenerate src/types/database.ts after schema changes
npx supabase stop
```

NoDrobe's local ports (553xx) are deliberately different from the Supabase defaults (543xx), so it can run alongside other local Supabase projects.

`.env.localdb.local` (gitignored) holds the local stack's well-known development URL and key for `dev:localdb`. Local auth emails (confirmation, password reset) are viewable in Mailpit at http://127.0.0.1:55324.

## Applying migrations to the hosted project

```bash
npx supabase login                         # opens the browser once
npx supabase link --project-ref <ref>      # <ref> is in the project URL; asks for the DB password
npx supabase db push                       # applies any migrations not yet on the hosted DB
```

Alternative without the CLI: paste each migration file, in order, into Dashboard → SQL Editor and run it.

## Backups

The Supabase Free plan has no downloadable point-in-time backups, and even paid daily backups live in the same provider. Don't treat Supabase as your only copy. NoDrobe's **Settings → Export & backup** produces an independent backup (.zip with photos). See [BACKUP.md](BACKUP.md).

Phase 8 added no migrations: offline data lives in the browser's IndexedDB, and restores use the existing insert grants (ids and created_at are insertable; times worn and last worn are rebuilt by the wear-history trigger).
