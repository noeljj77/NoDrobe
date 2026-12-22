import { getSupabase } from '@/services/supabase/client'
import type { ProcessedPhoto } from '@/services/image/processPhoto'
import { savedAnyway } from '@/services/supabase/network'
import { photoPaths } from '@/services/storage/paths'
import { removePhotos, uploadPhotoSet } from '@/services/storage/upload'
import type { WishlistItem, WishlistUpdate } from './types'
import type { toWishlistPayload } from './wishlist'

type Payload = ReturnType<typeof toWishlistPayload>

function fail(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

export async function listWishlist(): Promise<WishlistItem[]> {
  const { data, error } = await getSupabase().from('wishlist_items').select('*').order('created_at', { ascending: false })
  fail(error, "Couldn't load your wishlist")
  return data ?? []
}

export async function getWishlistItem(id: string): Promise<WishlistItem | null> {
  const { data, error } = await getSupabase().from('wishlist_items').select('*').eq('id', id).maybeSingle()
  fail(error, "Couldn't load this wishlist item")
  return data
}

async function uploadWishlistPhoto(userId: string, id: string, photo: ProcessedPhoto, onProgress?: (f: number) => void) {
  const paths = photoPaths(userId, 'wishlist', id, photo.full.type, photo.thumb.type)
  await uploadPhotoSet(paths, photo, onProgress)
  return paths
}

/** Add an entry. The form keeps the same `id` when saving is tried again, so it's never added twice. */
export async function createWishlistItem(input: {
  id: string
  userId: string
  values: Payload
  photo: ProcessedPhoto | null
  onProgress?: (fraction: number) => void
}): Promise<WishlistItem> {
  const { id } = input
  const paths = input.photo ? await uploadWishlistPhoto(input.userId, id, input.photo, input.onProgress) : null
  const { data, error } = await getSupabase()
    .from('wishlist_items')
    .insert({ id, ...input.values, image_path: paths?.full ?? null, thumbnail_path: paths?.thumb ?? null })
    .select()
    .single()
  if (data) return data
  if (error?.code === '23505') {
    const earlier = await getWishlistItem(id)
    if (earlier) return replacePhoto(earlier, input.values, { image_path: paths?.full ?? null, thumbnail_path: paths?.thumb ?? null })
  }
  const saved = await savedAnyway(error ?? {}, () => entryWithPhoto(id, paths?.full ?? null))
  if (saved && saved !== 'unknown') return saved
  if (!saved && paths) await removePhotos([paths.full, paths.thumb])
  throw new Error(`Couldn't save this wishlist item: ${error?.message ?? 'unknown error'}`)
}

export async function updateWishlistItem(id: string, patch: WishlistUpdate): Promise<WishlistItem> {
  const { data, error } = await getSupabase().from('wishlist_items').update(patch).eq('id', id).select().single()
  fail(error, "Couldn't save changes")
  return data!
}

/** The entry, if it's on the server with this photo. */
async function entryWithPhoto(id: string, path: string | null): Promise<WishlistItem | null> {
  const entry = await getWishlistItem(id)
  return entry && entry.image_path === path ? entry : null
}

/** Point an entry at another photo (or none); the old files go only once it does. */
async function replacePhoto(entry: WishlistItem, values: Payload, patch: { image_path: string | null; thumbnail_path: string | null }): Promise<WishlistItem> {
  let updated: WishlistItem
  try {
    updated = await updateWishlistItem(entry.id, { ...values, ...patch })
  } catch (e) {
    const saved = patch.image_path ? await savedAnyway(e as Error, () => entryWithPhoto(entry.id, patch.image_path)) : null
    if (!saved || saved === 'unknown') {
      if (!saved) await removePhotos([patch.image_path, patch.thumbnail_path])
      throw e
    }
    updated = saved
  }
  await removePhotos([entry.image_path, entry.thumbnail_path])
  return updated
}

/** Save edits, optionally replacing or removing the photo (old files go only after the row moves on). */
export async function saveWishlistEdits(input: {
  entry: WishlistItem
  values: Payload
  photo: ProcessedPhoto | 'remove' | null
  onProgress?: (fraction: number) => void
}): Promise<WishlistItem> {
  const { entry, values, photo } = input
  if (!photo) return updateWishlistItem(entry.id, values)
  if (photo === 'remove') return replacePhoto(entry, values, { image_path: null, thumbnail_path: null })
  const paths = await uploadWishlistPhoto(entry.user_id, entry.id, photo, input.onProgress)
  return replacePhoto(entry, values, { image_path: paths.full, thumbnail_path: paths.thumb })
}

/** Mark bought (now) or back to wanted. Moving back keeps any link to a wardrobe item. */
export function setPurchased(id: string, purchased: boolean): Promise<WishlistItem> {
  return updateWishlistItem(
    id,
    purchased ? { purchase_status: 'purchased', purchased_at: new Date().toISOString() } : { purchase_status: 'wanted', purchased_at: null },
  )
}

/** Record the wardrobe item made from this entry (marks it bought if it wasn't). */
export async function linkConvertedItem(entry: WishlistItem, itemId: string): Promise<WishlistItem> {
  return updateWishlistItem(entry.id, {
    converted_item_id: itemId,
    purchase_status: 'purchased',
    purchased_at: entry.purchased_at ?? new Date().toISOString(),
  })
}

export async function deleteWishlistItem(entry: WishlistItem): Promise<void> {
  const { error } = await getSupabase().from('wishlist_items').delete().eq('id', entry.id)
  fail(error, "Couldn't delete this wishlist item")
  await removePhotos([entry.image_path, entry.thumbnail_path])
}
