import { strFromU8, unzipSync } from 'fflate'
import { photoPaths } from '@/services/storage/paths'
import { uploadPhoto } from '@/services/storage/upload'
import { getSupabase } from '@/services/supabase/client'
import { readAccount } from './account'
import { backupSchema, describeIssues, zipPhotoPath, type Backup, type BackupItem, type BackupWishlistItem } from './format'
import { accountIdMap, backupIds, findDuplicateIds, planImport, type ImportPlan } from './plan'

export interface LoadedBackup {
  backup: Backup
  /** Photos in the .zip, by their path inside it ("photos/items/…"). */
  photos: Map<string, Uint8Array>
}

/** A file that isn't a usable NoDrobe backup, with reasons to show. */
export class BackupFileError extends Error {
  constructor(
    message: string,
    readonly details: string[] = [],
  ) {
    super(message)
    this.name = 'BackupFileError'
  }
}

const MAX_BYTES = 1024 * 1024 * 1024

export async function readBackupFile(file: File): Promise<LoadedBackup> {
  if (file.size > MAX_BYTES) throw new BackupFileError('This file is too large to be a NoDrobe backup.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const isZip = bytes[0] === 0x50 && bytes[1] === 0x4b // "PK"
  const photos = new Map<string, Uint8Array>()
  let text: string
  if (isZip) {
    let files: Record<string, Uint8Array>
    try {
      files = unzipSync(bytes)
    } catch {
      throw new BackupFileError("This .zip couldn't be opened. It may be damaged.")
    }
    // Allow the backup to sit inside a folder (re-zipped by hand).
    const jsonPath = Object.keys(files).find((p) => p === 'nodrobe.json' || p.endsWith('/nodrobe.json'))
    if (!jsonPath) throw new BackupFileError("This .zip doesn't contain a NoDrobe backup (nodrobe.json).")
    const prefix = jsonPath.slice(0, -'nodrobe.json'.length)
    for (const [path, data] of Object.entries(files)) {
      if (path.startsWith(`${prefix}photos/`) && data.length) photos.set(path.slice(prefix.length), data)
    }
    text = strFromU8(files[jsonPath]!)
  } else {
    text = new TextDecoder().decode(bytes)
  }

  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new BackupFileError("This file isn't a NoDrobe backup. Choose a .zip or .json exported from NoDrobe.")
  }
  if ((json as { format?: unknown })?.format !== 'nodrobe-backup') {
    throw new BackupFileError("This file isn't a NoDrobe backup. Choose a .zip or .json exported from NoDrobe.")
  }
  if ((json as { version?: unknown }).version !== 1) {
    throw new BackupFileError('This backup was made by a newer version of NoDrobe. Update the app and try again.')
  }
  const parsed = backupSchema.safeParse(json)
  if (!parsed.success) throw new BackupFileError('Parts of this backup are damaged, so nothing was imported.', describeIssues(parsed.error))
  const duplicates = findDuplicateIds(parsed.data.data)
  if (duplicates.length) throw new BackupFileError('This backup contains repeated records, so it can’t be trusted.', duplicates)
  return { backup: parsed.data, photos }
}

/** Compare a backup with the account as it is now. Nothing is written. */
export async function prepareImport(loaded: LoadedBackup, userId: string): Promise<ImportPlan> {
  const current = await readAccount()
  const sameAccount = loaded.backup.userId === userId
  if (sameAccount) return planImport(loaded.backup, current, true, (id) => id)
  const map = await accountIdMap(backupIds(loaded.backup.data), userId)
  return planImport(loaded.backup, current, false, (id) => map.get(id) ?? id)
}

export interface ImportResult {
  added: number
  replaced: number
  photos: number
  photosMissing: number
}

export type ImportProgress = (step: string, done?: number, total?: number) => void

const chunks = <T>(rows: T[], size = 200) => Array.from({ length: Math.ceil(rows.length / size) }, (_, i) => rows.slice(i * size, (i + 1) * size))
const typeOf = (path: string) => (path.endsWith('.webp') ? 'image/webp' : path.endsWith('.png') ? 'image/png' : 'image/jpeg')

function fail(error: { message: string } | null, what: string) {
  if (error) throw new Error(`Couldn't import ${what}: ${error.message}`)
}

/**
 * Write the plan to the account: new records are added; records that differ
 * are replaced only when `replace` is true (the user chose the backup's version).
 * Order follows the references: categories, clothes, outfits, plans, wear, wishlist, settings.
 */
export async function runImport(plan: ImportPlan, loaded: LoadedBackup, userId: string, replace: boolean, onProgress: ImportProgress): Promise<ImportResult> {
  const db = getSupabase()
  const result: ImportResult = { added: 0, replaced: 0, photos: 0, photosMissing: 0 }

  // Photos: uploaded from the .zip under this account's folders; without them,
  // a restore into the same account keeps the existing ones.
  const photoJobs = [...plan.items.add, ...plan.wishlist.add].filter((r) => r.image_path || r.thumbnail_path).length
  let photoDone = 0
  async function placePhotos<T extends BackupItem | BackupWishlistItem>(row: T, folder: 'items' | 'wishlist'): Promise<T> {
    const full = row.image_path ? loaded.photos.get(zipPhotoPath(row.image_path)) : undefined
    const thumb = row.thumbnail_path ? loaded.photos.get(zipPhotoPath(row.thumbnail_path)) : undefined
    if (!full && !thumb) {
      if (row.image_path || row.thumbnail_path) onProgress('Uploading photos', ++photoDone, photoJobs)
      if (plan.sameAccount) return row
      if (row.image_path || row.thumbnail_path) result.photosMissing++
      return { ...row, image_path: null, thumbnail_path: null }
    }
    const paths = photoPaths(userId, folder, row.id, typeOf(row.image_path ?? ''), typeOf(row.thumbnail_path ?? ''))
    const next = { ...row, image_path: null as string | null, thumbnail_path: null as string | null }
    try {
      if (full) {
        await uploadPhoto(paths.full, new Blob([full as Uint8Array<ArrayBuffer>], { type: typeOf(row.image_path!) }))
        next.image_path = paths.full
      }
      if (thumb) {
        await uploadPhoto(paths.thumb, new Blob([thumb as Uint8Array<ArrayBuffer>], { type: typeOf(row.thumbnail_path!) }))
        next.thumbnail_path = paths.thumb
      }
      result.photos++
    } catch {
      result.photosMissing++
    }
    onProgress('Uploading photos', ++photoDone, photoJobs)
    // A full photo alone still shows; a thumbnail alone stands in for it.
    return { ...next, image_path: next.image_path ?? next.thumbnail_path, thumbnail_path: next.thumbnail_path ?? next.image_path }
  }

  // ---- Categories (parents first)
  if (plan.categories.length) {
    onProgress('Adding your clothing types')
    for (const level of [plan.categories.filter((c) => !plan.categories.some((p) => p.id === c.parent_id)), plan.categories.filter((c) => plan.categories.some((p) => p.id === c.parent_id))]) {
      if (!level.length) continue
      const { error } = await db.from('clothing_categories').insert(level.map(({ system: _s, ...c }) => ({ ...c, user_id: userId })))
      fail(error, 'clothing types')
      result.added += level.length
    }
  }

  // ---- Clothes
  const items: BackupItem[] = []
  for (const item of plan.items.add) items.push(await placePhotos(item, 'items'))
  onProgress('Adding clothes')
  for (const part of chunks(items)) {
    const { error } = await db.from('clothing_items').insert(part.map(({ updated_at: _u, ...i }) => ({ ...i, user_id: userId })))
    fail(error, 'clothes')
    result.added += part.length
  }
  if (replace) {
    for (const { next } of plan.items.differ) {
      const { id, created_at: _c, updated_at: _u, image_path: _i, thumbnail_path: _t, ...fields } = next
      const { error } = await db.from('clothing_items').update(fields).eq('id', id)
      fail(error, next.name)
      result.replaced++
    }
  }

  // ---- Outfits and their pieces
  onProgress('Adding outfits')
  const outfits = plan.outfits.add
  for (const part of chunks(outfits)) {
    const { error } = await db.from('outfits').insert(part.map(({ pieces: _p, ...o }) => ({ ...o, user_id: userId })))
    fail(error, 'outfits')
    result.added += part.length
  }
  const pieces = outfits.flatMap((o) => o.pieces)
  if (replace) {
    for (const { next } of plan.outfits.differ) {
      const { id, pieces: replacement, created_at: _c, updated_at: _u, source: _s, ...fields } = next
      const { error } = await db.from('outfits').update(fields).eq('id', id)
      fail(error, next.name)
      const removed = await db.from('outfit_items').delete().eq('outfit_id', id)
      fail(removed.error, next.name)
      pieces.push(...replacement)
      result.replaced++
    }
  }
  for (const part of chunks(pieces)) {
    const { error } = await db.from('outfit_items').insert(part)
    fail(error, 'outfit pieces')
  }

  // ---- Calendar plans
  onProgress('Adding calendar plans')
  for (const part of chunks(plan.plans.add)) {
    const { error } = await db.from('outfit_calendar').insert(part.map((p) => ({ ...p, user_id: userId })))
    fail(error, 'calendar plans')
    result.added += part.length
  }
  if (replace) {
    for (const { next } of plan.plans.differ) {
      const { id, created_at: _c, updated_at: _u, ...fields } = next
      const { error } = await db.from('outfit_calendar').update(fields).eq('id', id)
      fail(error, 'a calendar plan')
      result.replaced++
    }
  }

  // ---- Wear history (times worn and last worn are rebuilt from it by the database)
  onProgress('Adding wear history')
  for (const part of chunks(plan.wear.add, 500)) {
    const { error } = await db.from('wear_history').insert(part.map((w) => ({ ...w, user_id: userId })))
    fail(error, 'wear history')
    result.added += part.length
  }

  // ---- Wishlist
  const wishlist: BackupWishlistItem[] = []
  for (const entry of plan.wishlist.add) wishlist.push(await placePhotos(entry, 'wishlist'))
  onProgress('Adding your wishlist')
  for (const part of chunks(wishlist)) {
    const { error } = await db.from('wishlist_items').insert(part.map((w) => ({ ...w, user_id: userId })))
    fail(error, 'wishlist')
    result.added += part.length
  }
  if (replace) {
    for (const { next } of plan.wishlist.differ) {
      const { id, created_at: _c, updated_at: _u, image_path: _i, thumbnail_path: _t, ...fields } = next
      const { error } = await db.from('wishlist_items').update(fields).eq('id', id)
      fail(error, next.name)
      result.replaced++
    }
  }

  // ---- Settings
  if (plan.settings.add.length) {
    const { error } = await db.from('application_settings').insert(plan.settings.add.map((s) => ({ ...s, setting_value: s.setting_value!, user_id: userId })))
    fail(error, 'settings')
    result.added += plan.settings.add.length
  }
  if (replace) {
    for (const { next } of plan.settings.differ) {
      const { error } = await db.from('application_settings').update({ setting_value: next.setting_value! }).eq('setting_key', next.setting_key)
      fail(error, 'settings')
      result.replaced++
    }
  }

  return result
}
