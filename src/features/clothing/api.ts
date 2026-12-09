import { toDateKey } from '@/features/calendar/calendarGrid'
import { getSupabase } from '@/services/supabase/client'
import { itemPhotoPaths } from '@/services/storage/paths'
import { removePhotos, uploadPhoto } from '@/services/storage/upload'
import type { ProcessedPhoto } from '@/services/image/processPhoto'
import type { LaundryStatus } from './options'
import type { Category, ClothingItem, ClothingItemUpdate } from './types'
import type { toItemPayload } from './schema'

type Payload = ReturnType<typeof toItemPayload>

function fail(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

export async function listClothingItems(): Promise<ClothingItem[]> {
  const { data, error } = await getSupabase().from('clothing_items').select('*').order('created_at', { ascending: false })
  fail(error, "Couldn't load your wardrobe")
  return data ?? []
}

export async function getClothingItem(id: string): Promise<ClothingItem | null> {
  const { data, error } = await getSupabase().from('clothing_items').select('*').eq('id', id).maybeSingle()
  fail(error, "Couldn't load this item")
  return data
}

export async function listCategories(): Promise<Category[]> {
  const { data, error } = await getSupabase()
    .from('clothing_categories')
    .select('*')
    .order('sort_order')
    .order('name')
  fail(error, "Couldn't load categories")
  return data ?? []
}

/** Upload both photo sizes with combined progress (0–1). Returns their paths. */
async function uploadItemPhotos(
  userId: string,
  itemId: string,
  photo: ProcessedPhoto,
  onProgress?: (fraction: number) => void,
) {
  const paths = itemPhotoPaths(userId, itemId, photo.full.type, photo.thumb.type)
  const total = photo.full.size + photo.thumb.size
  const loaded = { full: 0, thumb: 0 }
  const report = () => onProgress?.((loaded.full + loaded.thumb) / total)
  try {
    await Promise.all([
      uploadPhoto(paths.thumb, photo.thumb, { onProgress: (l) => ((loaded.thumb = l), report()) }),
      uploadPhoto(paths.full, photo.full, { onProgress: (l) => ((loaded.full = l), report()) }),
    ])
  } catch (e) {
    await removePhotos([paths.full, paths.thumb])
    throw e
  }
  onProgress?.(1)
  return paths
}

export async function createClothingItem(input: {
  userId: string
  values: Payload
  photo: ProcessedPhoto
  onProgress?: (fraction: number) => void
}): Promise<ClothingItem> {
  const id = crypto.randomUUID()
  const paths = await uploadItemPhotos(input.userId, id, input.photo, input.onProgress)
  const { data, error } = await getSupabase()
    .from('clothing_items')
    .insert({ id, ...input.values, image_path: paths.full, thumbnail_path: paths.thumb })
    .select()
    .single()
  if (error || !data) {
    // Don't leave orphaned photos behind if the row couldn't be saved.
    await removePhotos([paths.full, paths.thumb])
    throw new Error(`Couldn't save this item: ${error?.message ?? 'unknown error'}`)
  }
  return data
}

export async function updateClothingItem(id: string, patch: ClothingItemUpdate): Promise<ClothingItem> {
  const { data, error } = await getSupabase().from('clothing_items').update(patch).eq('id', id).select().single()
  fail(error, "Couldn't save changes")
  return data!
}

/**
 * Save edits, optionally replacing or removing the photo. New photos are
 * uploaded first; old files are removed only after the row points elsewhere.
 */
export async function saveClothingItemEdits(input: {
  item: ClothingItem
  values: Payload
  photo: ProcessedPhoto | 'remove' | null
  onProgress?: (fraction: number) => void
}): Promise<ClothingItem> {
  const { item, values, photo } = input
  let photoPatch: Pick<ClothingItemUpdate, 'image_path' | 'thumbnail_path'> = {}
  if (photo === 'remove') photoPatch = { image_path: null, thumbnail_path: null }
  else if (photo) {
    const paths = await uploadItemPhotos(item.user_id, item.id, photo, input.onProgress)
    photoPatch = { image_path: paths.full, thumbnail_path: paths.thumb }
  }
  let updated: ClothingItem
  try {
    updated = await updateClothingItem(item.id, { ...values, ...photoPatch })
  } catch (e) {
    if (photo && photo !== 'remove') await removePhotos([photoPatch.image_path, photoPatch.thumbnail_path])
    throw e
  }
  if (photo) await removePhotos([item.image_path, item.thumbnail_path])
  return updated
}

export interface ItemUsage {
  outfits: { id: string; name: string }[]
  plannedDates: number
}

/** What depends on an item: shown before deleting it, and on its detail screen. */
export async function getItemUsage(itemId: string): Promise<ItemUsage> {
  const { data, error } = await getSupabase()
    .from('outfit_items')
    .select('outfit_id, outfits(id, name)')
    .eq('clothing_item_id', itemId)
  fail(error, "Couldn't check where this item is used")
  const outfits = (data ?? [])
    .map((r) => r.outfits)
    .filter((o): o is { id: string; name: string } => !!o)
    .sort((a, b) => a.name.localeCompare(b.name))

  let plannedDates = 0
  if (outfits.length) {
    const today = toDateKey(new Date())
    const { count, error: calError } = await getSupabase()
      .from('outfit_calendar')
      .select('id', { count: 'exact', head: true })
      .in('outfit_id', outfits.map((o) => o.id))
      .gte('scheduled_date', today)
    fail(calError, "Couldn't check planned outfits")
    plannedDates = count ?? 0
  }
  return { outfits, plannedDates }
}

export async function deleteClothingItem(item: ClothingItem): Promise<void> {
  const { error } = await getSupabase().from('clothing_items').delete().eq('id', item.id)
  fail(error, "Couldn't delete this item")
  await removePhotos([item.image_path, item.thumbnail_path])
}

/** Log that an item was worn on a (local) date. Returns false if it was already logged that day. */
export async function logItemWorn(itemId: string, wornOn: string, setStatus: LaundryStatus | null): Promise<boolean> {
  const { data, error } = await getSupabase().rpc('mark_items_worn', {
    p_item_ids: [itemId],
    p_worn_on: wornOn,
    ...(setStatus ? { p_set_status: setStatus } : {}),
  })
  fail(error, "Couldn't log this wear")
  return (data ?? 0) > 0
}
