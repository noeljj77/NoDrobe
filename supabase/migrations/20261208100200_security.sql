-- =====================================================================
-- NoDrobe — security: privileges and Row Level Security.
--
-- Model: every user-owned row carries user_id; policies allow access only
-- when user_id = auth.uid(). Foreign keys to other user-owned rows are also
-- checked on write, so nobody can attach another user's item to their own
-- outfit even if they guessed its UUID.
--
-- The `anon` role (signed-out visitors) gets no table access at all.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Ownership helpers (private schema — not callable through the Data API)
-- They run as the caller, so RLS still applies inside them.
-- ---------------------------------------------------------------------
grant usage on schema private to authenticated;

create or replace function private.owns_clothing_item(item_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.clothing_items ci
    where ci.id = item_id and ci.user_id = (select auth.uid())
  );
$$;

create or replace function private.owns_outfit(target_outfit_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.outfits o
    where o.id = target_outfit_id and o.user_id = (select auth.uid())
  );
$$;

create or replace function private.can_use_category(target_category_id uuid)
returns boolean
language sql
stable
set search_path = ''
as $$
  select exists (
    select 1 from public.clothing_categories c
    where c.id = target_category_id
      and (c.user_id is null or c.user_id = (select auth.uid()))
  );
$$;

revoke all on function private.owns_clothing_item(uuid) from public;
revoke all on function private.owns_outfit(uuid) from public;
revoke all on function private.can_use_category(uuid) from public;
grant execute on function private.owns_clothing_item(uuid) to authenticated;
grant execute on function private.owns_outfit(uuid) to authenticated;
grant execute on function private.can_use_category(uuid) to authenticated;

-- Trigger/housekeeping functions are never called directly.
revoke all on function private.set_updated_at() from public;
revoke all on function private.handle_new_user() from public;
revoke all on function private.validate_category() from public;
revoke all on function private.validate_clothing_item_category() from public;

-- ---------------------------------------------------------------------
-- Table privileges
-- Supabase grants broad default privileges to anon/authenticated; tighten
-- them explicitly. RLS is the second, row-level layer on top of these.
-- ---------------------------------------------------------------------
revoke all on
  public.profiles, public.clothing_categories, public.clothing_items, public.outfits,
  public.outfit_items, public.outfit_calendar, public.wear_history,
  public.recommendation_history, public.wishlist_items, public.application_settings
from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

grant select, delete on public.clothing_categories to authenticated;
grant insert (id, user_id, parent_id, name, slug, sort_order) on public.clothing_categories to authenticated;
grant update (parent_id, name, slug, sort_order) on public.clothing_categories to authenticated;

-- wear_count / last_worn_on are derived from wear_history and are not writable.
grant select, delete on public.clothing_items to authenticated;
grant insert (
  id, user_id, name, category_id, subcategory_id, image_path, thumbnail_path,
  primary_colour, secondary_colour, brand, size, material, pattern,
  purchase_price, purchase_date, seasons, occasions, style_tags,
  description, notes, laundry_status, is_favourite, created_at
) on public.clothing_items to authenticated;
grant update (
  name, category_id, subcategory_id, image_path, thumbnail_path,
  primary_colour, secondary_colour, brand, size, material, pattern,
  purchase_price, purchase_date, seasons, occasions, style_tags,
  description, notes, laundry_status, is_favourite
) on public.clothing_items to authenticated;

grant select, insert, delete on public.outfits to authenticated;
grant update (name, description, occasion, style, tags, colour_palette, is_favourite, rating)
  on public.outfits to authenticated;

grant select, insert, delete on public.outfit_items to authenticated;
grant update (item_role, position) on public.outfit_items to authenticated;

grant select, insert, delete on public.outfit_calendar to authenticated;
grant update (outfit_id, scheduled_date, event_name, occasion, notes) on public.outfit_calendar to authenticated;

grant select, insert, delete on public.wear_history to authenticated;

grant select, insert, delete on public.recommendation_history to authenticated;
grant update (saved_outfit_id) on public.recommendation_history to authenticated;

grant select, insert, delete on public.wishlist_items to authenticated;
grant update (
  name, image_path, category_id, brand, colour, estimated_price, product_url,
  priority, purchase_status, notes, purchased_at, converted_item_id
) on public.wishlist_items to authenticated;

grant select, insert, delete on public.application_settings to authenticated;
grant update (setting_value) on public.application_settings to authenticated;

-- ---------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.clothing_categories enable row level security;
alter table public.clothing_items enable row level security;
alter table public.outfits enable row level security;
alter table public.outfit_items enable row level security;
alter table public.outfit_calendar enable row level security;
alter table public.wear_history enable row level security;
alter table public.recommendation_history enable row level security;
alter table public.wishlist_items enable row level security;
alter table public.application_settings enable row level security;

-- ---------------------------------------------------------------------
-- Policies
-- (select auth.uid()) is wrapped so Postgres evaluates it once per query.
-- ---------------------------------------------------------------------

-- profiles: read and update your own row. Rows are created by trigger.
create policy "profiles: read own" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "profiles: update own" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- clothing_categories: built-ins are readable by all users; custom ones by their owner.
create policy "categories: read built-in and own" on public.clothing_categories
  for select to authenticated using (user_id is null or user_id = (select auth.uid()));
create policy "categories: create own" on public.clothing_categories
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (parent_id is null or private.can_use_category(parent_id)));
create policy "categories: update own" on public.clothing_categories
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (parent_id is null or private.can_use_category(parent_id)));
create policy "categories: delete own" on public.clothing_categories
  for delete to authenticated using (user_id = (select auth.uid()));

-- clothing_items
create policy "items: read own" on public.clothing_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "items: create own" on public.clothing_items
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.can_use_category(category_id)
    and (subcategory_id is null or private.can_use_category(subcategory_id))
  );
create policy "items: update own" on public.clothing_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and private.can_use_category(category_id)
    and (subcategory_id is null or private.can_use_category(subcategory_id))
  );
create policy "items: delete own" on public.clothing_items
  for delete to authenticated using (user_id = (select auth.uid()));

-- outfits
create policy "outfits: read own" on public.outfits
  for select to authenticated using (user_id = (select auth.uid()));
create policy "outfits: create own" on public.outfits
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "outfits: update own" on public.outfits
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "outfits: delete own" on public.outfits
  for delete to authenticated using (user_id = (select auth.uid()));

-- outfit_items: both the outfit and the clothing item must be yours.
create policy "outfit items: read own" on public.outfit_items
  for select to authenticated using (private.owns_outfit(outfit_id));
create policy "outfit items: create own" on public.outfit_items
  for insert to authenticated
  with check (private.owns_outfit(outfit_id) and private.owns_clothing_item(clothing_item_id));
create policy "outfit items: update own" on public.outfit_items
  for update to authenticated
  using (private.owns_outfit(outfit_id))
  with check (private.owns_outfit(outfit_id) and private.owns_clothing_item(clothing_item_id));
create policy "outfit items: delete own" on public.outfit_items
  for delete to authenticated using (private.owns_outfit(outfit_id));

-- outfit_calendar
create policy "calendar: read own" on public.outfit_calendar
  for select to authenticated using (user_id = (select auth.uid()));
create policy "calendar: create own" on public.outfit_calendar
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (outfit_id is null or private.owns_outfit(outfit_id)));
create policy "calendar: update own" on public.outfit_calendar
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (outfit_id is null or private.owns_outfit(outfit_id)));
create policy "calendar: delete own" on public.outfit_calendar
  for delete to authenticated using (user_id = (select auth.uid()));

-- wear_history
create policy "wear history: read own" on public.wear_history
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wear history: create own" on public.wear_history
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and private.owns_clothing_item(clothing_item_id)
    and (outfit_id is null or private.owns_outfit(outfit_id))
  );
create policy "wear history: delete own" on public.wear_history
  for delete to authenticated using (user_id = (select auth.uid()));

-- recommendation_history
create policy "recommendations: read own" on public.recommendation_history
  for select to authenticated using (user_id = (select auth.uid()));
create policy "recommendations: create own" on public.recommendation_history
  for insert to authenticated
  with check (user_id = (select auth.uid()) and (saved_outfit_id is null or private.owns_outfit(saved_outfit_id)));
create policy "recommendations: update own" on public.recommendation_history
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and (saved_outfit_id is null or private.owns_outfit(saved_outfit_id)));
create policy "recommendations: delete own" on public.recommendation_history
  for delete to authenticated using (user_id = (select auth.uid()));

-- wishlist_items
create policy "wishlist: read own" on public.wishlist_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "wishlist: create own" on public.wishlist_items
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (category_id is null or private.can_use_category(category_id))
    and (converted_item_id is null or private.owns_clothing_item(converted_item_id))
  );
create policy "wishlist: update own" on public.wishlist_items
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or private.can_use_category(category_id))
    and (converted_item_id is null or private.owns_clothing_item(converted_item_id))
  );
create policy "wishlist: delete own" on public.wishlist_items
  for delete to authenticated using (user_id = (select auth.uid()));

-- application_settings
create policy "settings: read own" on public.application_settings
  for select to authenticated using (user_id = (select auth.uid()));
create policy "settings: create own" on public.application_settings
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "settings: update own" on public.application_settings
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "settings: delete own" on public.application_settings
  for delete to authenticated using (user_id = (select auth.uid()));
