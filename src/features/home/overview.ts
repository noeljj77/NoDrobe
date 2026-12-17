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

export interface RestingPiece {
  item: ClothingItem
  /** Days since it was last worn, or since it was added if never worn. */
  days: number
  neverWorn: boolean
}

const dayNumber = (iso: string) => Math.floor(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000)

/**
 * Pieces not worn for at least `days` (counting from when they were added if never worn),
 * longest-resting first. Pieces in the laundry are left out: they can't be worn right now.
 */
export function notWornLately(items: readonly ClothingItem[], today: string, days: number): RestingPiece[] {
  const now = dayNumber(today)
  return items
    .filter((i) => i.laundry_status !== 'in_laundry')
    .map((item) => ({ item, days: now - dayNumber(item.last_worn_on ?? item.created_at), neverWorn: !item.last_worn_on }))
    .filter((p) => p.days >= days)
    .sort((a, b) => b.days - a.days || a.item.name.localeCompare(b.item.name))
}

/** "3 weeks", "2 months", "a year": how long, in words. */
export function restingFor(days: number): string {
  if (days < 14) return `${days} ${days === 1 ? 'day' : 'days'}`
  if (days < 60) return `${Math.floor(days / 7)} weeks`
  if (days < 365) return `${Math.floor(days / 30)} months`
  const years = Math.floor(days / 365)
  return years === 1 ? 'over a year' : `over ${years} years`
}
