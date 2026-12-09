import type { Database } from '@/types/database'

export type WishlistItem = Database['public']['Tables']['wishlist_items']['Row']
export type WishlistUpdate = Database['public']['Tables']['wishlist_items']['Update']
export type WishlistPriority = Database['public']['Enums']['wishlist_priority']
export type WishlistStatus = Database['public']['Enums']['wishlist_status']
