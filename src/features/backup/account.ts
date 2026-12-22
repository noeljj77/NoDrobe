import { getSupabase } from '@/services/supabase/client'
import type { BackupData } from './format'
import { allRows } from '@/services/supabase/allRows'

const ITEM_COLUMNS =
  'id, name, category_id, subcategory_id, image_path, thumbnail_path, original_image_path, back_image_path, back_thumbnail_path, back_original_image_path, primary_colour, secondary_colour, brand, size, material, pattern, purchase_price, purchase_date, seasons, occasions, style_tags, description, notes, laundry_status, is_favourite, created_at, updated_at'
const OUTFIT_COLUMNS = 'id, name, description, occasion, style, tags, colour_palette, is_favourite, rating, source, created_at, updated_at'
const WISHLIST_COLUMNS =
  'id, name, image_path, thumbnail_path, category_id, brand, colour, estimated_price, product_url, priority, purchase_status, notes, purchased_at, converted_item_id, created_at, updated_at'

/** Read everything in the signed-in account, in the backup's shape. */
export async function readAccount(): Promise<BackupData> {
  const db = getSupabase()
  const [categories, items, outfits, outfitPieces, plans, wear, wishlist, settings] = await Promise.all([
    allRows((a, b) => db.from('clothing_categories').select('id, user_id, parent_id, name, slug, sort_order').order('id').range(a, b), "Couldn't read your categories"),
    allRows((a, b) => db.from('clothing_items').select(ITEM_COLUMNS).order('id').range(a, b), "Couldn't read your clothes"),
    allRows((a, b) => db.from('outfits').select(OUTFIT_COLUMNS).order('id').range(a, b), "Couldn't read your outfits"),
    allRows((a, b) => db.from('outfit_items').select('id, outfit_id, clothing_item_id, item_role, position').order('id').range(a, b), "Couldn't read your outfits"),
    allRows((a, b) => db.from('outfit_calendar').select('id, outfit_id, scheduled_date, event_name, occasion, notes, created_at, updated_at').order('id').range(a, b), "Couldn't read your calendar"),
    allRows((a, b) => db.from('wear_history').select('id, clothing_item_id, outfit_id, worn_on, created_at').order('id').range(a, b), "Couldn't read your wear history"),
    allRows((a, b) => db.from('wishlist_items').select(WISHLIST_COLUMNS).order('id').range(a, b), "Couldn't read your wishlist"),
    allRows((a, b) => db.from('application_settings').select('setting_key, setting_value').order('setting_key').range(a, b), "Couldn't read your settings"),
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
