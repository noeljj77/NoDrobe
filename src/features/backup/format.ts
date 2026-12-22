import { z } from 'zod'

/**
 * The NoDrobe backup file (nodrobe.json, alone or inside a .zip with photos).
 *
 * Rows are stored as the app reads them, without user_id. Categories carry
 * their slugs so a backup can be matched to the built-in ones on any
 * NoDrobe database. Derived values (times worn, last worn) are left out:
 * they're rebuilt from the wear history on import.
 */
export const BACKUP_FORMAT = 'nodrobe-backup'
/** 2 adds a piece's back photo and the uncut originals of cut-out photos. Version 1 files still restore. */
export const BACKUP_VERSION = 2

const id = z.guid()
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a date like 2026-12-09')
const timestamp = z.string().min(10)
const text = z.string().nullable()
const list = z.array(z.string())
const money = z.number().nonnegative().nullable()

export const categorySchema = z.object({
  id,
  parent_id: id.nullable(),
  name: z.string().trim().min(1).max(40),
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  sort_order: z.number().int(),
  /** Built into NoDrobe (matched by slug), rather than added by the user. */
  system: z.boolean(),
})

export const itemSchema = z.object({
  id,
  name: z.string().trim().min(1),
  category_id: id,
  subcategory_id: id.nullable(),
  image_path: text,
  thumbnail_path: text,
  // Added in version 2 (absent from version 1 files).
  original_image_path: text.default(null),
  back_image_path: text.default(null),
  back_thumbnail_path: text.default(null),
  back_original_image_path: text.default(null),
  primary_colour: text,
  secondary_colour: text,
  brand: text,
  size: text,
  material: text,
  pattern: text,
  purchase_price: money,
  purchase_date: date.nullable(),
  seasons: list,
  occasions: list,
  style_tags: list,
  description: text,
  notes: text,
  laundry_status: z.enum(['clean', 'worn', 'in_laundry']),
  is_favourite: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
})

export const outfitSchema = z.object({
  id,
  name: z.string().trim().min(1),
  description: text,
  occasion: text,
  style: text,
  tags: list,
  colour_palette: list,
  is_favourite: z.boolean(),
  rating: z.number().int().min(1).max(5).nullable(),
  source: z.string(),
  created_at: timestamp,
  updated_at: timestamp,
})

export const outfitPieceSchema = z.object({
  id,
  outfit_id: id,
  clothing_item_id: id,
  item_role: z.enum(['top', 'bottom', 'footwear', 'outerwear', 'accessory', 'full_body', 'other']),
  position: z.number().int(),
})

export const planSchema = z.object({
  id,
  outfit_id: id.nullable(),
  scheduled_date: date,
  event_name: text,
  occasion: text,
  notes: text,
  created_at: timestamp,
  updated_at: timestamp,
})

export const wearSchema = z.object({
  id,
  clothing_item_id: id,
  outfit_id: id.nullable(),
  worn_on: date,
  created_at: timestamp,
})

export const wishlistSchema = z.object({
  id,
  name: z.string().trim().min(1),
  image_path: text,
  thumbnail_path: text,
  category_id: id.nullable(),
  brand: text,
  colour: text,
  estimated_price: money,
  product_url: text,
  priority: z.enum(['low', 'medium', 'high']),
  purchase_status: z.enum(['wanted', 'purchased']),
  notes: text,
  purchased_at: timestamp.nullable(),
  converted_item_id: id.nullable(),
  created_at: timestamp,
  updated_at: timestamp,
})

export const settingSchema = z.object({
  setting_key: z.string().regex(/^[a-z0-9_.]{1,60}$/),
  setting_value: z.json().refine((v) => v !== null, 'A setting needs a value'),
})

export const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.union([z.literal(1), z.literal(BACKUP_VERSION)]),
  exportedAt: timestamp,
  appVersion: z.string(),
  /** Whose account it came from: restoring into the same account keeps ids. */
  userId: id,
  /** True if the .zip has a photos/ folder with each photo. */
  includesPhotos: z.boolean(),
  data: z.object({
    categories: z.array(categorySchema),
    items: z.array(itemSchema),
    outfits: z.array(outfitSchema),
    outfitPieces: z.array(outfitPieceSchema),
    plans: z.array(planSchema),
    wear: z.array(wearSchema),
    wishlist: z.array(wishlistSchema),
    settings: z.array(settingSchema),
  }),
})

export type Backup = z.infer<typeof backupSchema>
export type BackupData = Backup['data']
export type BackupCategory = z.infer<typeof categorySchema>
export type BackupItem = z.infer<typeof itemSchema>
export type BackupOutfit = z.infer<typeof outfitSchema>
export type BackupOutfitPiece = z.infer<typeof outfitPieceSchema>
export type BackupPlan = z.infer<typeof planSchema>
export type BackupWear = z.infer<typeof wearSchema>
export type BackupWishlistItem = z.infer<typeof wishlistSchema>
export type BackupSetting = z.infer<typeof settingSchema>

/** Where a stored photo goes inside the zip: "photos/" + its path without the owner's folder. */
export const zipPhotoPath = (storagePath: string) => `photos/${storagePath.split('/').slice(1).join('/')}`

/** Readable problems from a failed parse, at most a few. */
export function describeIssues(error: z.ZodError, max = 3): string[] {
  return error.issues.slice(0, max).map((i) => `${i.path.join('.') || 'file'}: ${i.message}`)
}

/** The setting that says when the last full backup was saved, so every device knows. */
export const LAST_BACKUP_KEY = 'backup.last'
