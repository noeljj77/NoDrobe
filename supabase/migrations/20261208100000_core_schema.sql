-- =====================================================================
-- NoDrobe — core schema
-- Tables, enums, constraints, indexes and housekeeping triggers.
-- Security (RLS + grants) lives in 20261208100200_security.sql.
-- =====================================================================

-- Private schema for helper functions that must not be exposed through the
-- Data API (PostgREST only exposes `public` and `graphql_public`).
create schema if not exists private;

-- ---------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------
create type public.laundry_status as enum ('clean', 'worn', 'in_laundry');

create type public.outfit_item_role as enum (
  'top', 'bottom', 'footwear', 'outerwear', 'accessory', 'full_body', 'other'
);

create type public.wishlist_priority as enum ('low', 'medium', 'high');

create type public.wishlist_status as enum ('wanted', 'purchased');

-- ---------------------------------------------------------------------
-- Housekeeping
-- ---------------------------------------------------------------------
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles — one row per auth user, created automatically on sign-up
-- ---------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 60),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(btrim(new.raw_user_meta_data ->> 'display_name'), 60), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- ---------------------------------------------------------------------
-- clothing_categories — two-level tree.
-- user_id IS NULL  => built-in category, visible to everyone.
-- user_id = owner  => the user's own custom category.
-- ---------------------------------------------------------------------
create table public.clothing_categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users (id) on delete cascade,
  parent_id uuid references public.clothing_categories (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  slug text not null check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint clothing_categories_unique_slug unique nulls not distinct (user_id, parent_id, slug),
  constraint clothing_categories_not_self_parent check (parent_id is null or parent_id <> id)
);

create index clothing_categories_parent_idx on public.clothing_categories (parent_id);
create index clothing_categories_user_idx on public.clothing_categories (user_id);

-- Only two levels: a subcategory's parent must itself be top-level.
create or replace function private.validate_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.parent_id is not null and exists (
    select 1 from public.clothing_categories p
    where p.id = new.parent_id and p.parent_id is not null
  ) then
    raise exception 'Subcategories cannot have their own subcategories'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger clothing_categories_validate
  before insert or update of parent_id on public.clothing_categories
  for each row execute function private.validate_category();

-- ---------------------------------------------------------------------
-- clothing_items
-- ---------------------------------------------------------------------
create table public.clothing_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  category_id uuid not null references public.clothing_categories (id) on delete restrict,
  subcategory_id uuid references public.clothing_categories (id) on delete restrict,
  -- Storage object paths inside the private `wardrobe` bucket: {user_id}/items/...
  image_path text check (image_path is null or char_length(image_path) <= 300),
  thumbnail_path text check (thumbnail_path is null or char_length(thumbnail_path) <= 300),
  primary_colour text check (primary_colour is null or char_length(primary_colour) <= 30),
  secondary_colour text check (secondary_colour is null or char_length(secondary_colour) <= 30),
  brand text check (brand is null or char_length(brand) <= 60),
  size text check (size is null or char_length(size) <= 20),
  material text check (material is null or char_length(material) <= 60),
  pattern text check (pattern is null or char_length(pattern) <= 30),
  purchase_price numeric(12, 2) check (purchase_price is null or purchase_price >= 0),
  purchase_date date,
  seasons text[] not null default '{}' check (cardinality(seasons) <= 8),
  occasions text[] not null default '{}' check (cardinality(occasions) <= 12),
  style_tags text[] not null default '{}' check (cardinality(style_tags) <= 12),
  description text check (description is null or char_length(description) <= 1000),
  notes text check (notes is null or char_length(notes) <= 1000),
  laundry_status public.laundry_status not null default 'clean',
  is_favourite boolean not null default false,
  -- Maintained by triggers on wear_history; clients cannot write these columns.
  wear_count integer not null default 0 check (wear_count >= 0),
  last_worn_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index clothing_items_user_created_idx on public.clothing_items (user_id, created_at desc);
create index clothing_items_user_category_idx on public.clothing_items (user_id, category_id);
create index clothing_items_user_laundry_idx on public.clothing_items (user_id, laundry_status);
create index clothing_items_user_last_worn_idx on public.clothing_items (user_id, last_worn_on desc nulls last);
create index clothing_items_subcategory_idx on public.clothing_items (subcategory_id);
create index clothing_items_occasions_gin on public.clothing_items using gin (occasions);
create index clothing_items_style_tags_gin on public.clothing_items using gin (style_tags);

create trigger clothing_items_set_updated_at
  before update on public.clothing_items
  for each row execute function private.set_updated_at();

-- category must be top-level; subcategory must belong to that category.
create or replace function private.validate_clothing_item_category()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if exists (
    select 1 from public.clothing_categories c
    where c.id = new.category_id and c.parent_id is not null
  ) then
    raise exception 'category_id must be a top-level category' using errcode = 'check_violation';
  end if;

  if new.subcategory_id is not null and not exists (
    select 1 from public.clothing_categories c
    where c.id = new.subcategory_id and c.parent_id = new.category_id
  ) then
    raise exception 'subcategory_id must belong to category_id' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger clothing_items_validate_category
  before insert or update of category_id, subcategory_id on public.clothing_items
  for each row execute function private.validate_clothing_item_category();

-- ---------------------------------------------------------------------
-- outfits
-- ---------------------------------------------------------------------
create table public.outfits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text check (description is null or char_length(description) <= 1000),
  occasion text check (occasion is null or char_length(occasion) <= 30),
  style text check (style is null or char_length(style) <= 30),
  tags text[] not null default '{}' check (cardinality(tags) <= 12),
  colour_palette text[] not null default '{}' check (cardinality(colour_palette) <= 8),
  is_favourite boolean not null default false,
  rating smallint check (rating is null or rating between 1 and 5),
  source text not null default 'manual' check (source in ('manual', 'generated')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index outfits_user_created_idx on public.outfits (user_id, created_at desc);

create trigger outfits_set_updated_at
  before update on public.outfits
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- outfit_items — which clothes make up an outfit, and in what role.
-- Roles are not limited to one-per-outfit: unusual but valid combinations
-- (two layered tops, several accessories) are allowed.
-- ---------------------------------------------------------------------
create table public.outfit_items (
  id uuid primary key default gen_random_uuid(),
  outfit_id uuid not null references public.outfits (id) on delete cascade,
  clothing_item_id uuid not null references public.clothing_items (id) on delete cascade,
  item_role public.outfit_item_role not null,
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  constraint outfit_items_unique_item unique (outfit_id, clothing_item_id)
);

create index outfit_items_clothing_item_idx on public.outfit_items (clothing_item_id);

-- ---------------------------------------------------------------------
-- outfit_calendar — planned outfits per date
-- ---------------------------------------------------------------------
create table public.outfit_calendar (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  -- Plans survive outfit deletion (the event name/notes are still useful).
  outfit_id uuid references public.outfits (id) on delete set null,
  scheduled_date date not null,
  event_name text check (event_name is null or char_length(event_name) <= 80),
  occasion text check (occasion is null or char_length(occasion) <= 30),
  notes text check (notes is null or char_length(notes) <= 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- The same outfit cannot be planned twice on the same day.
  constraint outfit_calendar_unique_plan unique (user_id, scheduled_date, outfit_id)
);

create index outfit_calendar_user_date_idx on public.outfit_calendar (user_id, scheduled_date);
create index outfit_calendar_outfit_idx on public.outfit_calendar (outfit_id);

create trigger outfit_calendar_set_updated_at
  before update on public.outfit_calendar
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- wear_history — one row per item per day worn.
-- worn_on is the user's local calendar date (sent by the client).
-- ---------------------------------------------------------------------
create table public.wear_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  clothing_item_id uuid not null references public.clothing_items (id) on delete cascade,
  outfit_id uuid references public.outfits (id) on delete set null,
  worn_on date not null,
  created_at timestamptz not null default now(),
  -- Prevents accidental duplicate records for the same item on the same day.
  constraint wear_history_unique_item_day unique (clothing_item_id, worn_on)
);

create index wear_history_user_worn_idx on public.wear_history (user_id, worn_on desc);
create index wear_history_outfit_idx on public.wear_history (outfit_id, worn_on);

-- ---------------------------------------------------------------------
-- recommendation_history — every generated combination, for repetition
-- avoidance. combination_key = sorted item ids joined with ',' .
-- ---------------------------------------------------------------------
create table public.recommendation_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  combination_key text not null check (char_length(combination_key) <= 1000),
  item_ids uuid[] not null check (cardinality(item_ids) between 1 and 12),
  recommendation_mode text not null check (char_length(recommendation_mode) <= 30),
  score numeric(5, 2),
  generated_at timestamptz not null default now(),
  saved_outfit_id uuid references public.outfits (id) on delete set null
);

create index recommendation_history_user_generated_idx on public.recommendation_history (user_id, generated_at desc);
create index recommendation_history_user_key_idx on public.recommendation_history (user_id, combination_key);
create index recommendation_history_saved_outfit_idx on public.recommendation_history (saved_outfit_id);

-- ---------------------------------------------------------------------
-- wishlist_items
-- ---------------------------------------------------------------------
create table public.wishlist_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  image_path text check (image_path is null or char_length(image_path) <= 300),
  category_id uuid references public.clothing_categories (id) on delete set null,
  brand text check (brand is null or char_length(brand) <= 60),
  colour text check (colour is null or char_length(colour) <= 30),
  estimated_price numeric(12, 2) check (estimated_price is null or estimated_price >= 0),
  product_url text check (product_url is null or (product_url ~* '^https?://' and char_length(product_url) <= 2000)),
  priority public.wishlist_priority not null default 'medium',
  purchase_status public.wishlist_status not null default 'wanted',
  notes text check (notes is null or char_length(notes) <= 1000),
  purchased_at timestamptz,
  -- Set when a purchased wishlist entry is moved into the wardrobe.
  converted_item_id uuid references public.clothing_items (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index wishlist_items_user_created_idx on public.wishlist_items (user_id, created_at desc);
create index wishlist_items_category_idx on public.wishlist_items (category_id);
create index wishlist_items_converted_idx on public.wishlist_items (converted_item_id);

create trigger wishlist_items_set_updated_at
  before update on public.wishlist_items
  for each row execute function private.set_updated_at();

-- ---------------------------------------------------------------------
-- application_settings — key/value preferences per user
-- ---------------------------------------------------------------------
create table public.application_settings (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  setting_key text not null check (setting_key ~ '^[a-z0-9_.]{1,60}$'),
  setting_value jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, setting_key)
);

create trigger application_settings_set_updated_at
  before update on public.application_settings
  for each row execute function private.set_updated_at();
