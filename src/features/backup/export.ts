import { strToU8, Zip, ZipDeflate, ZipPassThrough, zipSync, type Zippable } from 'fflate'
import { format } from 'date-fns'
import { LAUNDRY_STATUSES, labelFor } from '@/features/clothing/options'
import { PHOTO_BUCKET } from '@/services/storage/paths'
import { getSupabase } from '@/services/supabase/client'
import { readAccount } from './account'
import { toCsv } from './csv'
import { BACKUP_FORMAT, BACKUP_VERSION, zipPhotoPath, type Backup, type BackupData } from './format'

export interface ExportResult {
  file: File
  /** Photos that couldn't be downloaded (the backup still has their details). */
  missingPhotos: number
}

export type ExportProgress = (step: string, done?: number, total?: number) => void

const stamp = () => format(new Date(), 'yyyy-MM-dd')
const words = (value: string | null) => (value ? value.charAt(0).toUpperCase() + value.slice(1).replace(/-/g, ' ') : '')

export function toBackup(userId: string, data: BackupData, includesPhotos: boolean): Backup {
  return { format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: new Date().toISOString(), appVersion: __APP_VERSION__, userId, includesPhotos, data }
}

/** Every stored photo the backup refers to. */
export function photoPathsIn(data: BackupData): string[] {
  const paths = [
    ...data.items.flatMap((r) => [r.image_path, r.thumbnail_path, r.original_image_path, r.back_image_path, r.back_thumbnail_path, r.back_original_image_path]),
    ...data.wishlist.flatMap((r) => [r.image_path, r.thumbnail_path]),
  ]
  return [...new Set(paths.filter((p): p is string => !!p))]
}

/** Download every photo, handing each on as it arrives. Returns how many couldn't be. */
async function downloadPhotos(paths: string[], onPhoto: (path: string, bytes: Uint8Array) => void, onProgress: ExportProgress): Promise<number> {
  let missing = 0
  let done = 0
  const queue = [...paths]
  const storage = getSupabase().storage.from(PHOTO_BUCKET)
  const worker = async () => {
    for (let path = queue.shift(); path; path = queue.shift()) {
      const { data, error } = await storage.download(path)
      if (error || !data) missing++
      else onPhoto(path, new Uint8Array(await data.arrayBuffer()))
      onProgress('Downloading photos', ++done, paths.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(4, paths.length) }, worker))
  return missing
}

/**
 * A .zip built piece by piece into Blobs, which the browser can keep out of memory: with
 * hundreds of photos, holding them all plus the finished file at once can close the app on iPhone.
 */
function zipWriter() {
  const parts: Blob[] = []
  let failure: Error | null = null
  const zip = new Zip((error, chunk) => {
    if (error) failure = error
    else parts.push(new Blob([chunk as Uint8Array<ArrayBuffer>]))
  })
  const add = (entry: ZipDeflate | ZipPassThrough, bytes: Uint8Array) => {
    zip.add(entry)
    entry.push(bytes, true)
  }
  return {
    text: (name: string, text: string) => add(new ZipDeflate(name), strToU8(text)),
    /** Already compressed (a photo): stored as it is. */
    photo: (name: string, bytes: Uint8Array) => add(new ZipPassThrough(name), bytes),
    finish: (name: string) => {
      zip.end()
      if (failure) throw failure
      return new File(parts, name, { type: 'application/zip' })
    },
  }
}

const README = `NoDrobe backup

nodrobe.json   everything in your wardrobe: clothes, outfits, calendar plans,
               wear history, wishlist and settings
photos/        the photos and thumbnails (if you chose to include them)

To restore it, open NoDrobe > Settings > Export & backup > Restore a backup,
and choose this file. You'll see what it contains before anything changes.
`

/** A complete backup: a .zip with the data and (optionally) every photo. */
export async function exportBackup(userId: string, includePhotos: boolean, onProgress: ExportProgress): Promise<ExportResult> {
  onProgress('Reading your wardrobe')
  const data = await readAccount()
  if (!includePhotos) {
    const json = JSON.stringify(toBackup(userId, data, false), null, 2)
    return { file: new File([json], `nodrobe-backup-${stamp()}.json`, { type: 'application/json' }), missingPhotos: 0 }
  }
  const zip = zipWriter()
  zip.text('nodrobe.json', JSON.stringify(toBackup(userId, data, true), null, 2))
  zip.text('README.txt', README)
  const missingPhotos = await downloadPhotos(photoPathsIn(data), (path, bytes) => zip.photo(zipPhotoPath(path), bytes), onProgress)
  onProgress('Packing the backup')
  return { file: zip.finish(`nodrobe-backup-${stamp()}.zip`), missingPhotos }
}

/** Spreadsheets of each part of the wardrobe, as a .zip of CSV files. */
export function toSpreadsheets(data: BackupData): Zippable {
  const category = new Map(data.categories.map((c) => [c.id, c.name]))
  const item = new Map(data.items.map((i) => [i.id, i.name]))
  const outfit = new Map(data.outfits.map((o) => [o.id, o.name]))
  const wearCount = new Map<string, number>()
  const lastWorn = new Map<string, string>()
  for (const w of data.wear) {
    wearCount.set(w.clothing_item_id, (wearCount.get(w.clothing_item_id) ?? 0) + 1)
    if (w.worn_on > (lastWorn.get(w.clothing_item_id) ?? '')) lastWorn.set(w.clothing_item_id, w.worn_on)
  }
  const pieces = new Map<string, string[]>()
  for (const p of [...data.outfitPieces].sort((a, b) => a.position - b.position)) pieces.set(p.outfit_id, [...(pieces.get(p.outfit_id) ?? []), item.get(p.clothing_item_id) ?? '?'])
  const byName = <T extends { name: string }>(rows: T[]) => [...rows].sort((a, b) => a.name.localeCompare(b.name))

  const files: Record<string, string> = {
    'clothing.csv': toCsv(byName(data.items), [
      { header: 'Name', value: (i) => i.name },
      { header: 'Section', value: (i) => category.get(i.category_id) },
      { header: 'Type', value: (i) => (i.subcategory_id ? category.get(i.subcategory_id) : '') },
      { header: 'Colour', value: (i) => words(i.primary_colour) },
      { header: 'Second colour', value: (i) => words(i.secondary_colour) },
      { header: 'Brand', value: (i) => i.brand },
      { header: 'Size', value: (i) => i.size },
      { header: 'Material', value: (i) => i.material },
      { header: 'Pattern', value: (i) => words(i.pattern) },
      { header: 'Price', value: (i) => i.purchase_price },
      { header: 'Bought on', value: (i) => i.purchase_date },
      { header: 'Seasons', value: (i) => i.seasons.map(words) },
      { header: 'Occasions', value: (i) => i.occasions.map(words) },
      { header: 'Tags', value: (i) => i.style_tags },
      { header: 'Laundry', value: (i) => labelFor(LAUNDRY_STATUSES, i.laundry_status) },
      { header: 'Favourite', value: (i) => i.is_favourite },
      { header: 'Times worn', value: (i) => wearCount.get(i.id) ?? 0 },
      { header: 'Last worn', value: (i) => lastWorn.get(i.id) },
      { header: 'Description', value: (i) => i.description },
      { header: 'Notes', value: (i) => i.notes },
      { header: 'Added', value: (i) => i.created_at.slice(0, 10) },
    ]),
    'outfits.csv': toCsv(byName(data.outfits), [
      { header: 'Name', value: (o) => o.name },
      { header: 'Pieces', value: (o) => pieces.get(o.id) ?? [] },
      { header: 'Occasion', value: (o) => words(o.occasion) },
      { header: 'Style', value: (o) => words(o.style) },
      { header: 'Tags', value: (o) => o.tags },
      { header: 'Favourite', value: (o) => o.is_favourite },
      { header: 'Rating', value: (o) => o.rating },
      { header: 'Description', value: (o) => o.description },
      { header: 'Created', value: (o) => o.created_at.slice(0, 10) },
    ]),
    'calendar-plans.csv': toCsv([...data.plans].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)), [
      { header: 'Date', value: (p) => p.scheduled_date },
      { header: 'Outfit', value: (p) => (p.outfit_id ? outfit.get(p.outfit_id) : '') },
      { header: 'Event', value: (p) => p.event_name },
      { header: 'Occasion', value: (p) => words(p.occasion) },
      { header: 'Notes', value: (p) => p.notes },
    ]),
    'wear-history.csv': toCsv([...data.wear].sort((a, b) => b.worn_on.localeCompare(a.worn_on)), [
      { header: 'Date', value: (w) => w.worn_on },
      { header: 'Piece', value: (w) => item.get(w.clothing_item_id) },
      { header: 'Outfit', value: (w) => (w.outfit_id ? outfit.get(w.outfit_id) : '') },
    ]),
    'wishlist.csv': toCsv(byName(data.wishlist), [
      { header: 'Name', value: (w) => w.name },
      { header: 'Status', value: (w) => (w.purchase_status === 'purchased' ? 'Bought' : 'Wanted') },
      { header: 'Priority', value: (w) => words(w.priority) },
      { header: 'Category', value: (w) => (w.category_id ? category.get(w.category_id) : '') },
      { header: 'Brand', value: (w) => w.brand },
      { header: 'Colour', value: (w) => words(w.colour) },
      { header: 'Price', value: (w) => w.estimated_price },
      { header: 'Link', value: (w) => w.product_url },
      { header: 'Notes', value: (w) => w.notes },
      { header: 'Bought on', value: (w) => w.purchased_at?.slice(0, 10) },
      { header: 'Added', value: (w) => w.created_at.slice(0, 10) },
    ]),
  }
  return Object.fromEntries(Object.entries(files).map(([name, csv]) => [name, strToU8(csv)]))
}

export async function exportSpreadsheets(onProgress: ExportProgress): Promise<ExportResult> {
  onProgress('Reading your wardrobe')
  const zip = zipSync(toSpreadsheets(await readAccount()))
  return { file: new File([zip as Uint8Array<ArrayBuffer>], `nodrobe-spreadsheets-${stamp()}.zip`, { type: 'application/zip' }), missingPhotos: 0 }
}

/**
 * Hand a file to the user: the share sheet on iPhone ("Save to Files"),
 * a download elsewhere. False if they closed the share sheet without saving it.
 */
export async function saveFile(file: File): Promise<boolean> {
  const touch = window.matchMedia?.('(pointer: coarse)').matches
  if (touch && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name })
      return true
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return false
      // Fall back to a download.
    }
  }
  const url = URL.createObjectURL(file)
  const a = Object.assign(document.createElement('a'), { href: url, download: file.name })
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return true
}
