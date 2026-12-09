import type { Database } from '@/types/database'

export type OutfitRole = Database['public']['Enums']['outfit_item_role']
export type Outfit = Database['public']['Tables']['outfits']['Row']

export interface OutfitItemRef {
  clothing_item_id: string
  item_role: OutfitRole
  position: number
}

export type OutfitWithItems = Outfit & { outfit_items: OutfitItemRef[] }

/** One piece in the outfit being built. */
export interface Selection {
  itemId: string
  role: OutfitRole
}
