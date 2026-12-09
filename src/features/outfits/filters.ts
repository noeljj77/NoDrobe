import type { ClothingItem } from '@/features/clothing/types'
import { normaliseText } from '@/features/clothing/filters'
import type { OutfitWithItems } from './types'

export const OUTFIT_SORTS = [
  { value: 'recent', label: 'Newest' },
  { value: 'oldest', label: 'Oldest' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'name', label: 'Alphabetical' },
] as const
export type OutfitSort = (typeof OUTFIT_SORTS)[number]['value']

export interface OutfitFilters {
  q: string
  occasions: string[]
  styles: string[]
  favourites: boolean
  sort: OutfitSort
}

export const DEFAULT_OUTFIT_FILTERS: OutfitFilters = { q: '', occasions: [], styles: [], favourites: false, sort: 'recent' }

const SORTS = new Set<string>(OUTFIT_SORTS.map((s) => s.value))

export function outfitFiltersFromParams(p: URLSearchParams): OutfitFilters {
  const sort = p.get('sort') ?? 'recent'
  return {
    q: p.get('q') ?? '',
    occasions: p.getAll('occasion'),
    styles: p.getAll('style'),
    favourites: p.get('fav') === '1',
    sort: (SORTS.has(sort) ? sort : 'recent') as OutfitSort,
  }
}

export function outfitFiltersToParams(f: OutfitFilters): URLSearchParams {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  for (const o of f.occasions) p.append('occasion', o)
  for (const s of f.styles) p.append('style', s)
  if (f.favourites) p.set('fav', '1')
  if (f.sort !== 'recent') p.set('sort', f.sort)
  return p
}

export const countOutfitRefinements = (f: OutfitFilters) => f.occasions.length + f.styles.length + (f.favourites ? 1 : 0)

/** Search covers the outfit's own text and the names/brands of its pieces. */
export function matchesOutfitSearch(o: OutfitWithItems, q: string, items: ReadonlyMap<string, ClothingItem>): boolean {
  const tokens = normaliseText(q).replace(/-/g, ' ').split(/\s+/).filter(Boolean)
  if (!tokens.length) return true
  const hay = normaliseText(
    [
      o.name,
      o.description,
      o.occasion,
      o.style,
      ...o.tags,
      ...o.colour_palette,
      ...o.outfit_items.flatMap((r) => {
        const i = items.get(r.clothing_item_id)
        return i ? [i.name, i.brand] : []
      }),
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/-/g, ' '),
  )
  return tokens.every((t) => hay.includes(t))
}

export function applyOutfitFilters(
  outfits: readonly OutfitWithItems[],
  f: OutfitFilters,
  items: ReadonlyMap<string, ClothingItem>,
): OutfitWithItems[] {
  const list = outfits.filter(
    (o) =>
      (f.occasions.length === 0 || (o.occasion !== null && f.occasions.includes(o.occasion))) &&
      (f.styles.length === 0 || (o.style !== null && f.styles.includes(o.style))) &&
      (!f.favourites || o.is_favourite) &&
      matchesOutfitSearch(o, f.q, items),
  )
  const byNewest = (a: OutfitWithItems, b: OutfitWithItems) => b.created_at.localeCompare(a.created_at)
  switch (f.sort) {
    case 'recent':
      return list.sort(byNewest)
    case 'oldest':
      return list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    case 'rating':
      // Unrated outfits go last.
      return list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || byNewest(a, b))
    case 'name':
      return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
  }
}
