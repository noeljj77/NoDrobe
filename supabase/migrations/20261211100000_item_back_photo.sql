-- =====================================================================
-- Clothing photos: an optional back photo, and the uncut original of
-- each photo whose background was removed on the phone (so the owner
-- can switch back). All files live under {user_id}/items/{id}/ like the
-- front photo; the storage policies already enforce the user folder.
-- =====================================================================

alter table public.clothing_items
  add column back_image_path text check (back_image_path is null or char_length(back_image_path) <= 300),
  add column back_thumbnail_path text check (back_thumbnail_path is null or char_length(back_thumbnail_path) <= 300),
  add column original_image_path text check (original_image_path is null or char_length(original_image_path) <= 300),
  add column back_original_image_path text check (back_original_image_path is null or char_length(back_original_image_path) <= 300);

grant insert (back_image_path, back_thumbnail_path, original_image_path, back_original_image_path)
  on public.clothing_items to authenticated;
grant update (back_image_path, back_thumbnail_path, original_image_path, back_original_image_path)
  on public.clothing_items to authenticated;
