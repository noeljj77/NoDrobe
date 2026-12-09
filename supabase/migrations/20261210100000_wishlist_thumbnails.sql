-- =====================================================================
-- Wishlist photos get a small thumbnail, like wardrobe items, so the
-- wishlist grid never downloads full-size photos.
-- =====================================================================

alter table public.wishlist_items
  add column thumbnail_path text check (thumbnail_path is null or char_length(thumbnail_path) <= 300);

grant update (thumbnail_path) on public.wishlist_items to authenticated;

-- A purchased entry records when; a wanted one never has a purchase date.
alter table public.wishlist_items
  add constraint wishlist_items_purchased_at_status
  check (purchase_status = 'purchased' or purchased_at is null);
