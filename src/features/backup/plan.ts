import type {
  Backup,
  BackupCategory,
  BackupData,
  BackupItem,
  BackupOutfit,
  BackupOutfitPiece,
  BackupPlan,
  BackupSetting,
  BackupWear,
  BackupWishlistItem,
} from './format'
import { LAST_BACKUP_KEY } from './format'

/**
 * Working out what an import would do, before anything is written.
 *
 * Each record in the backup is either new (added), already here unchanged
 * (skipped), or here but different (a conflict: kept as it is unless the
 * user explicitly chooses the backup's version). Nothing is ever deleted.
 */

export type OutfitWithPieces = BackupOutfit & { pieces: BackupOutfitPiece[] }

export interface Changes<T> {
  add: T[]
  /** Here already but different: replaced only if the user chooses to. */
  differ: { next: T; current: T }[]
  /** Here already and the same. */
  same: number
}

export interface ImportPlan {
  sameAccount: boolean
  /** The user's own categories to create (built-in ones are matched by name). */
  categories: (BackupCategory & { system: false })[]
  items: Changes<BackupItem>
  outfits: Changes<OutfitWithPieces>
  plans: Changes<BackupPlan>
  wear: Changes<BackupWear>
  wishlist: Changes<BackupWishlistItem>
  settings: Changes<BackupSetting>
  /** Already here without a photo the backup has: each record with only its missing photos. */
  photos: { items: BackupItem[]; wishlist: BackupWishlistItem[] }
  /** Things left out, in plain words. */
  notes: string[]
}

/** What's in the account now, in the backup's shape. */
export type CurrentData = BackupData

/** Gives each backup id the id it gets in this account (same account: unchanged). */
export type IdMap = (id: string) => string

const empty = <T>(): Changes<T> => ({ add: [], differ: [], same: 0 })
const byId = <T extends { id: string }>(rows: readonly T[]) => new Map(rows.map((r) => [r.id, r]))
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Compare two records on everything except bookkeeping fields. */
function sameRecord<T extends object>(a: T, b: T, ignore: readonly string[]): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].filter((k) => !ignore.includes(k)))
  for (const k of keys) {
    if (JSON.stringify((a as Record<string, unknown>)[k] ?? null) !== JSON.stringify((b as Record<string, unknown>)[k] ?? null)) return false
  }
  return true
}

const TIMESTAMPS = ['created_at', 'updated_at'] as const
const PHOTO_FIELDS = [
  'image_path',
  'thumbnail_path',
  'original_image_path',
  'back_image_path',
  'back_thumbnail_path',
  'back_original_image_path',
] as const
/** The columns of each photo a record can have, its main file first. */
const PHOTO_SIDES = [
  ['image_path', 'thumbnail_path', 'original_image_path'],
  ['back_image_path', 'back_thumbnail_path', 'back_original_image_path'],
] as const

/** The backup's record with only the photos the current one lacks, or null if it lacks none. */
function missingPhotos<T extends object>(next: T, current: T | undefined): T | null {
  if (!current) return null
  const here = current as Record<string, unknown>
  const row = { ...next } as Record<string, unknown>
  let found = false
  for (const columns of PHOTO_SIDES) {
    const lacking = !here[columns[0]] && !here[columns[1]] && !!(row[columns[0]] ?? row[columns[1]])
    if (lacking) found = true
    else for (const c of columns) if (c in row) row[c] = null
  }
  return found ? (row as T) : null
}

function sort<T extends object>(changes: Changes<T>, next: T, current: T | undefined, ignore: readonly string[]) {
  if (!current) changes.add.push(next)
  else if (sameRecord(next, current, ignore)) changes.same++
  else changes.differ.push({ next, current })
}

/** Ids within the backup must be unique per table, or it can't be trusted. */
export function findDuplicateIds(data: BackupData): string[] {
  const problems: string[] = []
  const tables = { categories: data.categories, clothes: data.items, outfits: data.outfits, 'outfit pieces': data.outfitPieces, plans: data.plans, 'wear history': data.wear, wishlist: data.wishlist }
  for (const [name, rows] of Object.entries(tables)) {
    const seen = new Set<string>()
    const dupes = new Set<string>()
    for (const r of rows) (seen.has(r.id) ? dupes : seen).add(r.id)
    if (dupes.size) problems.push(`${plural(dupes.size, 'id')} repeated in ${name}`)
  }
  const keys = data.settings.map((s) => s.setting_key)
  if (new Set(keys).size !== keys.length) problems.push('A setting appears twice')
  return problems
}

export function planImport(backup: Backup, current: CurrentData, sameAccount: boolean, mapId: IdMap): ImportPlan {
  const data = backup.data
  const notes: string[] = []
  const plan: ImportPlan = {
    sameAccount,
    categories: [],
    items: empty(),
    outfits: empty(),
    plans: empty(),
    wear: empty(),
    wishlist: empty(),
    settings: empty(),
    photos: { items: [], wishlist: [] },
    notes,
  }

  // ---- Categories: built-in ones by slug, the user's own by slug or id, else created.
  const categoryMap = new Map<string, string>()
  const currentById = byId(current.categories)
  const findCurrent = (parent: string | null, slug: string, system: boolean) =>
    current.categories.find((c) => c.system === system && c.parent_id === parent && c.slug === slug)
  const ordered = [...data.categories].sort((a, b) => Number(a.parent_id !== null) - Number(b.parent_id !== null))
  for (const c of ordered) {
    const parent = c.parent_id ? categoryMap.get(c.parent_id) : null
    if (parent === undefined) continue // its parent couldn't be matched
    const match = findCurrent(parent, c.slug, c.system) ?? (c.system ? findCurrent(parent, c.slug, false) : undefined)
    if (match) {
      categoryMap.set(c.id, match.id)
      continue
    }
    const id = mapId(c.id)
    const existing = currentById.get(id)
    if (existing) {
      categoryMap.set(c.id, existing.id)
      continue
    }
    // A built-in type missing here (an older or newer NoDrobe) becomes the user's own.
    plan.categories.push({ ...c, id, parent_id: parent, system: false })
    categoryMap.set(c.id, id)
  }
  const category = (id: string | null) => (id ? categoryMap.get(id) : null)

  // ---- Clothes
  const items = byId(current.items)
  const itemIds = new Set(current.items.map((i) => i.id))
  let unplaced = 0
  for (const item of data.items) {
    const category_id = category(item.category_id)
    if (!category_id) {
      unplaced++
      continue
    }
    const subcategory_id = item.subcategory_id ? (category(item.subcategory_id) ?? null) : null
    const next: BackupItem = { ...item, id: mapId(item.id), category_id, subcategory_id }
    itemIds.add(next.id)
    sort(plan.items, next, items.get(next.id), [...TIMESTAMPS, ...PHOTO_FIELDS])
    const lacking = backup.includesPhotos && missingPhotos(next, items.get(next.id))
    if (lacking) plan.photos.items.push(lacking)
  }
  if (unplaced) notes.push(`${plural(unplaced, 'piece')} of clothing with a type that couldn't be matched`)

  // ---- Outfits, with their pieces
  const outfits = byId(current.outfits)
  const outfitIds = new Set(current.outfits.map((o) => o.id))
  const piecesOf = (rows: readonly BackupOutfitPiece[]) => {
    const map = new Map<string, BackupOutfitPiece[]>()
    for (const p of rows) map.set(p.outfit_id, [...(map.get(p.outfit_id) ?? []), p])
    return map
  }
  const backupPieces = piecesOf(data.outfitPieces)
  const currentPieces = piecesOf(current.outfitPieces)
  const pieceKey = (p: BackupOutfitPiece) => `${p.clothing_item_id}:${p.item_role}:${p.position}`
  let missingPieces = 0
  for (const outfit of data.outfits) {
    const id = mapId(outfit.id)
    const pieces = (backupPieces.get(outfit.id) ?? [])
      .map((p) => ({ ...p, id: mapId(p.id), outfit_id: id, clothing_item_id: mapId(p.clothing_item_id) }))
      .filter((p) => itemIds.has(p.clothing_item_id) || (missingPieces++, false))
    const next: OutfitWithPieces = { ...outfit, id, pieces }
    outfitIds.add(id)
    const here = outfits.get(id)
    const current = here && { ...here, pieces: currentPieces.get(id) ?? [] }
    if (!current) plan.outfits.add.push(next)
    else if (
      sameRecord<BackupOutfit>(outfit, here, [...TIMESTAMPS, 'id']) &&
      JSON.stringify(pieces.map(pieceKey).sort()) === JSON.stringify(current.pieces.map(pieceKey).sort())
    )
      plan.outfits.same++
    else plan.outfits.differ.push({ next, current })
  }
  if (missingPieces) notes.push(`${plural(missingPieces, 'outfit piece')} whose clothing isn't in the backup`)

  // ---- Calendar plans: an outfit is planned once a day, whatever the plan's id
  const plans = byId(current.plans)
  const dayKey = (p: BackupPlan) => (p.outfit_id ? `${p.scheduled_date}:${p.outfit_id}` : null)
  const planned = new Map(current.plans.map((p) => [dayKey(p), p.id]))
  for (const p of data.plans) {
    const outfit_id = p.outfit_id && outfitIds.has(mapId(p.outfit_id)) ? mapId(p.outfit_id) : null
    const next: BackupPlan = { ...p, id: mapId(p.id), outfit_id }
    const key = dayKey(next)
    // Planned again by hand since the backup: adding or moving this one there would clash with it.
    if (key && planned.has(key) && planned.get(key) !== next.id) plan.plans.same++
    else sort(plan.plans, next, plans.get(next.id), TIMESTAMPS)
  }

  // ---- Wear history: one entry per piece per day
  const worn = new Set(current.wear.map((w) => `${w.clothing_item_id}:${w.worn_on}`))
  const wearIds = new Set(current.wear.map((w) => w.id))
  let unknownWear = 0
  for (const w of data.wear) {
    const clothing_item_id = mapId(w.clothing_item_id)
    if (!itemIds.has(clothing_item_id)) {
      unknownWear++
      continue
    }
    const next: BackupWear = { ...w, id: mapId(w.id), clothing_item_id, outfit_id: w.outfit_id && outfitIds.has(mapId(w.outfit_id)) ? mapId(w.outfit_id) : null }
    const key = `${clothing_item_id}:${w.worn_on}`
    if (wearIds.has(next.id) || worn.has(key)) plan.wear.same++
    else {
      plan.wear.add.push(next)
      worn.add(key)
    }
  }
  if (unknownWear) notes.push(`${plural(unknownWear, 'wear record')} for clothing that isn't in the backup`)

  // ---- Wishlist
  const wishlist = byId(current.wishlist)
  for (const w of data.wishlist) {
    const converted = w.converted_item_id && itemIds.has(mapId(w.converted_item_id)) ? mapId(w.converted_item_id) : null
    const next: BackupWishlistItem = { ...w, id: mapId(w.id), category_id: category(w.category_id) ?? null, converted_item_id: converted }
    sort(plan.wishlist, next, wishlist.get(next.id), [...TIMESTAMPS, ...PHOTO_FIELDS])
    const lacking = backup.includesPhotos && missingPhotos(next, wishlist.get(next.id))
    if (lacking) plan.photos.wishlist.push(lacking)
  }

  // ---- Settings, by key
  const settings = new Map(current.settings.map((s) => [s.setting_key, s]))
  for (const s of data.settings) {
    // When the last backup was made always moves on: not a choice to put to the user.
    if (s.setting_key === LAST_BACKUP_KEY && settings.has(s.setting_key)) plan.settings.same++
    else sort(plan.settings, s, settings.get(s.setting_key), [])
  }

  return plan
}

/** Totals for the preview. */
export function summarisePlan(plan: ImportPlan) {
  const sections = [plan.items, plan.outfits, plan.plans, plan.wear, plan.wishlist, plan.settings] as Changes<unknown>[]
  return {
    add: sections.reduce((n, s) => n + s.add.length, 0) + plan.categories.length,
    differ: sections.reduce((n, s) => n + s.differ.length, 0),
    same: sections.reduce((n, s) => n + s.same, 0),
    photos: plan.photos.items.length + plan.photos.wishlist.length,
  }
}

/**
 * Ids for a backup restored into a different account: derived from the
 * account and the original id, so importing the same backup twice is
 * recognised instead of duplicating everything.
 */
export async function accountIdMap(ids: Iterable<string>, userId: string): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const encoder = new TextEncoder()
  await Promise.all(
    [...new Set(ids)].map(async (id) => {
      const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(`${userId}:${id}`))).slice(0, 16)
      bytes[6] = (bytes[6]! & 0x0f) | 0x50 // version 5 (name-based)
      bytes[8] = (bytes[8]! & 0x3f) | 0x80 // RFC 4122 variant
      const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')
      map.set(id, `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`)
    }),
  )
  return map
}

/** Every id in a backup (to build an account id map). */
export function backupIds(data: BackupData): string[] {
  return [
    ...data.categories.map((c) => c.id),
    ...data.items.map((i) => i.id),
    ...data.outfits.map((o) => o.id),
    ...data.outfitPieces.map((p) => p.id),
    ...data.plans.map((p) => p.id),
    ...data.wear.map((w) => w.id),
    ...data.wishlist.map((w) => w.id),
  ]
}
