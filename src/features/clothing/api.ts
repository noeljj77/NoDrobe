import { toDateKey } from '@/features/calendar/calendarGrid'
import { getSupabase } from '@/services/supabase/client'
import { savedAnyway } from '@/services/supabase/network'
import { itemPhotoPaths } from '@/services/storage/paths'
import { removePhotos, uploadFiles } from '@/services/storage/upload'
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

export type PhotoSide = 'front' | 'back'

/** The columns holding each side's photo, thumbnail and (for a cut-out) uncut original. */
export const PHOTO_COLUMNS = {
  front: { full: 'image_path', thumb: 'thumbnail_path', original: 'original_image_path' },
  back: { full: 'back_image_path', thumb: 'back_thumbnail_path', original: 'back_original_image_path' },
} as const

type PhotoPatch = Pick<
  ClothingItemUpdate,
  'image_path' | 'thumbnail_path' | 'original_image_path' | 'back_image_path' | 'back_thumbnail_path' | 'back_original_image_path'
>

/** Every stored file of one side of an item (or of both sides). */
export function itemPhotoFiles(item: Pick<ClothingItem, keyof PhotoPatch>, side?: PhotoSide): (string | null)[] {
  const sides: PhotoSide[] = side ? [side] : ['front', 'back']
  return sides.flatMap((s) => Object.values(PHOTO_COLUMNS[s]).map((column) => item[column]))
}

/**
 * Leave out photo columns that would only write null over null, so saving a piece
 * never names columns it doesn't use (and works before a migration reaches a database).
 */
function onlyChanges(patch: PhotoPatch, current?: Partial<Record<keyof PhotoPatch, string | null>>): PhotoPatch {
  return Object.fromEntries(Object.entries(patch).filter(([key, value]) => value !== null || (current?.[key as keyof PhotoPatch] ?? null) !== null)) as PhotoPatch
}

const clearedSide = (side: PhotoSide): PhotoPatch =>
  Object.fromEntries(Object.values(PHOTO_COLUMNS[side]).map((column) => [column, null])) as PhotoPatch

/** Upload the photos of the given sides at once with combined progress (0–1). Returns the column values. */
async function uploadItemPhotos(
  userId: string,
  itemId: string,
  photos: Partial<Record<PhotoSide, ProcessedPhoto>>,
  onProgress?: (fraction: number) => void,
): Promise<PhotoPatch> {
  const files: { path: string; blob: Blob }[] = []
  const patch: Record<string, string | null> = {}
  for (const side of ['front', 'back'] as const) {
    const photo = photos[side]
    if (!photo) continue
    const paths = itemPhotoPaths(userId, itemId, { full: photo.full.type, thumb: photo.thumb.type, original: photo.original?.type }, side)
    files.push({ path: paths.thumb, blob: photo.thumb }, { path: paths.full, blob: photo.full })
    if (paths.original && photo.original) files.push({ path: paths.original, blob: photo.original })
    const columns = PHOTO_COLUMNS[side]
    patch[columns.full] = paths.full
    patch[columns.thumb] = paths.thumb
    patch[columns.original] = paths.original
  }
  if (files.length) await uploadFiles(files, onProgress)
  return patch as PhotoPatch
}

/**
 * Add a piece. `id` is chosen by the form and stays the same when saving is tried again, so
 * a first try that did reach the server is updated instead of adding the piece twice.
 */
export async function createClothingItem(input: {
  id: string
  userId: string
  values: Payload
  photo: ProcessedPhoto
  backPhoto?: ProcessedPhoto | null
  onProgress?: (fraction: number) => void
}): Promise<ClothingItem> {
  const { id } = input
  const photos = await uploadItemPhotos(input.userId, id, { front: input.photo, back: input.backPhoto ?? undefined }, input.onProgress)
  const { data, error } = await getSupabase()
    .from('clothing_items')
    .insert({ id, ...input.values, ...onlyChanges(photos) })
    .select()
    .single()
  if (data) return data
  if (error?.code === '23505') {
    const earlier = await getClothingItem(id)
    if (earlier) return replacePhotos(earlier, input.values, onlyChanges({ ...clearedSide('back'), ...photos }, earlier), ['front', 'back'])
  }
  const saved = await savedAnyway(error ?? {}, () => itemWithPhotos(id, photos))
  if (saved && saved !== 'unknown') return saved
  // Don't leave orphaned photos behind if the row couldn't be saved.
  if (!saved) await removePhotos(Object.values(photos))
  throw new Error(`Couldn't save this item: ${error?.message ?? 'unknown error'}`)
}

export async function updateClothingItem(id: string, patch: ClothingItemUpdate): Promise<ClothingItem> {
  const { data, error } = await getSupabase().from('clothing_items').update(patch).eq('id', id).select().single()
  fail(error, "Couldn't save changes")
  return data!
}

/** The piece, if it's on the server with these photos. */
async function itemWithPhotos(id: string, photos: PhotoPatch): Promise<ClothingItem | null> {
  const item = await getClothingItem(id)
  return item && Object.entries(photos).every(([column, path]) => item[column as keyof PhotoPatch] === path) ? item : null
}

/** Point a piece at photos just uploaded; the old files of those sides go only once it does. */
async function replacePhotos(item: ClothingItem, values: Payload, patch: PhotoPatch, sides: readonly PhotoSide[]): Promise<ClothingItem> {
  let updated: ClothingItem
  try {
    updated = await updateClothingItem(item.id, { ...values, ...patch })
  } catch (e) {
    const uploaded = Object.fromEntries(Object.entries(patch).filter(([, path]) => path)) as PhotoPatch
    const hasNew = Object.keys(uploaded).length > 0
    const saved = hasNew ? await savedAnyway(e as Error, () => itemWithPhotos(item.id, uploaded)) : null
    if (!saved || saved === 'unknown') {
      if (!saved) await removePhotos(Object.values(uploaded))
      throw e
    }
    updated = saved
  }
  await removePhotos(sides.flatMap((side) => itemPhotoFiles(item, side)))
  return updated
}

/** A new photo for one side, 'remove' to take it away, or null to leave it as it is. */
export type PhotoEdit = ProcessedPhoto | 'remove' | null

/**
 * Save edits, optionally replacing or removing the front and back photos. New photos
 * are uploaded first; old files are removed only after the row points elsewhere.
 */
export async function saveClothingItemEdits(input: {
  item: ClothingItem
  values: Payload
  photo: PhotoEdit
  backPhoto?: PhotoEdit
  onProgress?: (fraction: number) => void
}): Promise<ClothingItem> {
  const { item, values } = input
  const edits: Record<PhotoSide, PhotoEdit> = { front: input.photo, back: input.backPhoto ?? null }
  const uploads: Partial<Record<PhotoSide, ProcessedPhoto>> = {}
  let photoPatch: PhotoPatch = {}
  for (const side of ['front', 'back'] as const) {
    const edit = edits[side]
    if (edit === 'remove') photoPatch = { ...photoPatch, ...clearedSide(side) }
    else if (edit) uploads[side] = edit
  }
  const uploaded = await uploadItemPhotos(item.user_id, item.id, uploads, input.onProgress)
  photoPatch = onlyChanges({ ...photoPatch, ...uploaded }, item)
  return replacePhotos(item, values, photoPatch, (['front', 'back'] as const).filter((side) => edits[side]))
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
  await removePhotos(itemPhotoFiles(item))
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
