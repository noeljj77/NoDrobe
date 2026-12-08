-- =====================================================================
-- NoDrobe — private photo storage.
--
-- One private bucket, `wardrobe`. Every object path starts with the
-- owner's user id:   {user_id}/items/{item_id}/{file}
--                    {user_id}/wishlist/{entry_id}/{file}
-- Policies allow access only to objects under your own user id folder.
-- Photos are served to the app with short-lived signed URLs; the bucket is
-- never public.
-- =====================================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wardrobe', 'wardrobe', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "wardrobe: read own photos" on storage.objects
  for select to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "wardrobe: upload own photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "wardrobe: replace own photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "wardrobe: delete own photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'wardrobe' and (storage.foldername(name))[1] = (select auth.uid())::text);
