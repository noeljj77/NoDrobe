import type { ClothingItem } from '@/features/clothing/types'

export interface WardrobeOverview {
  total: number
  favourites: number
  clean: number
  worn: number
  inLaundry: number
}

export function computeOverview(items: readonly ClothingItem[]): WardrobeOverview {
  const o: WardrobeOverview = { total: items.length, favourites: 0, clean: 0, worn: 0, inLaundry: 0 }
  for (const i of items) {
    if (i.is_favourite) o.favourites += 1
    if (i.laundry_status === 'clean') o.clean += 1
    else if (i.laundry_status === 'worn') o.worn += 1
    else o.inLaundry += 1
  }
  return o
}

export function recentlyAdded(items: readonly ClothingItem[], limit = 8): ClothingItem[] {
  return [...items].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, limit)
}

export function recentlyWorn(items: readonly ClothingItem[], limit = 8): ClothingItem[] {
  return items
    .filter((i) => i.last_worn_on)
    .sort((a, b) => b.last_worn_on!.localeCompare(a.last_worn_on!) || b.updated_at.localeCompare(a.updated_at))
    .slice(0, limit)
}
