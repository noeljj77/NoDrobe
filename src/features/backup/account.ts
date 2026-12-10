import { getSupabase } from '@/services/supabase/client'
import type { BackupData } from './format'

/**
 * Read everything in the signed-in account, in the backup's shape.
 * PostgREST returns at most 1000 rows per request, so tables are paged.
 */
const PAGE = 1000

async function all<T>(query: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, what: string): Promise<T[]> {
  const rows: T[] = []
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query(from, from + PAGE - 1)
    if (error) throw new Error(`Couldn't read your ${what}: ${error.message}`)
    rows.push(...(data ?? []))
    if (!data || data.length < PAGE) return rows
  }
}

const ITEM_COLUMNS =
  'id, name, category_id, subcategory_id, image_path, thumbnail_path, original_image_path, back_image_path, back_thumbnail_path, back_original_image_path, primary_colour, secondary_colour, brand, size, material, pattern, purchase_price, purchase_date, seasons, occasions, style_tags, description, notes, laundry_status, is_favourite, created_at, updated_at'
const OUTFIT_COLUMNS = 'id, name, description, occasion, style, tags, colour_palette, is_favourite, rating, source, created_at, updated_at'
const WISHLIST_COLUMNS =
  'id, name, image_path, thumbnail_path, category_id, brand, colour, estimated_price, product_url, priority, purchase_status, notes, purchased_at, converted_item_id, created_at, updated_at'

export async function readAccount(): Promise<BackupData> {
  const db = getSupabase()
  const [categories, items, outfits, outfitPieces, plans, wear, wishlist, settings] = await Promise.all([
    all((a, b) => db.from('clothing_categories').select('id, user_id, parent_id, name, slug, sort_order').order('id').range(a, b), 'categories'),
    all((a, b) => db.from('clothing_items').select(ITEM_COLUMNS).order('id').range(a, b), 'clothes'),
    all((a, b) => db.from('outfits').select(OUTFIT_COLUMNS).order('id').range(a, b), 'outfits'),
    all((a, b) => db.from('outfit_items').select('id, outfit_id, clothing_item_id, item_role, position').order('id').range(a, b), 'outfits'),
    all((a, b) => db.from('outfit_calendar').select('id, outfit_id, scheduled_date, event_name, occasion, notes, created_at, updated_at').order('id').range(a, b), 'calendar'),
    all((a, b) => db.from('wear_history').select('id, clothing_item_id, outfit_id, worn_on, created_at').order('id').range(a, b), 'wear history'),
    all((a, b) => db.from('wishlist_items').select(WISHLIST_COLUMNS).order('id').range(a, b), 'wishlist'),
    all((a, b) => db.from('application_settings').select('setting_key, setting_value').order('setting_key').range(a, b), 'settings'),
  ])
  return {
    categories: categories.map(({ user_id, ...c }) => ({ ...c, system: user_id === null })),
    items,
    outfits,
    outfitPieces,
    plans,
    wear,
    wishlist,
    settings: settings as BackupData['settings'],
  }
}
