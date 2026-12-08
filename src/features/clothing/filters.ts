import type { WardrobeSectionSlug } from '@/constants/categories'
import type { LaundryStatus } from './options'
import type { CategoryIndex, ClothingItem } from './types'

export const SORT_OPTIONS = [
  { value: 'recent', label: 'Recently added' },
  { value: 'oldest', label: 'Oldest added' },
  { value: 'name', label: 'Alphabetical' },
  { value: 'most-worn', label: 'Most worn' },
  { value: 'least-worn', label: 'Least worn' },
  { value: 'recently-worn', label: 'Recently worn' },
  { value: 'category', label: 'Category' },
] as const

export type SortKey = (typeof SORT_OPTIONS)[number]['value']

export interface WardrobeFilters {
  q: string
  section: WardrobeSectionSlug
  subcategories: string[]
  colours: string[]
  brands: string[]
  occasions: string[]
  styles: string[]
  seasons: string[]
  laundry: LaundryStatus[]
  favourites: boolean
  sort: SortKey
}

export const DEFAULT_FILTERS: WardrobeFilters = {
  q: '',
  section: 'all',
  subcategories: [],
  colours: [],
  brands: [],
  occasions: [],
  styles: [],
  seasons: [],
  laundry: [],
  favourites: false,
  sort: 'recent',
}

const SECTION_SLUGS = new Set(['all', 'tops', 'bottoms', 'footwear', 'accessories', 'traditional', 'outerwear'])
const SORT_KEYS = new Set<string>(SORT_OPTIONS.map((o) => o.value))
const LAUNDRY = new Set(['clean', 'worn', 'in_laundry'])

// ------------------------------------------------------------------ URL state

/** Filters live in the URL so Back from an item keeps your place. Multi-values use repeated params. */
export function filtersFromParams(params: URLSearchParams): WardrobeFilters {
  const section = params.get('section') ?? 'all'
  const sort = params.get('sort') ?? 'recent'
  return {
    q: params.get('q') ?? '',
    section: (SECTION_SLUGS.has(section) ? section : 'all') as WardrobeSectionSlug,
    subcategories: params.getAll('sub'),
    colours: params.getAll('colour'),
    brands: params.getAll('brand'),
    occasions: params.getAll('occasion'),
    styles: params.getAll('style'),
    seasons: params.getAll('season'),
    laundry: params.getAll('laundry').filter((v): v is LaundryStatus => LAUNDRY.has(v)),
    favourites: params.get('fav') === '1',
    sort: (SORT_KEYS.has(sort) ? sort : 'recent') as SortKey,
  }
}

export function filtersToParams(f: WardrobeFilters): URLSearchParams {
  const p = new URLSearchParams()
  if (f.q) p.set('q', f.q)
  if (f.section !== 'all') p.set('section', f.section)
  for (const v of f.subcategories) p.append('sub', v)
  for (const v of f.colours) p.append('colour', v)
  for (const v of f.brands) p.append('brand', v)
  for (const v of f.occasions) p.append('occasion', v)
  for (const v of f.styles) p.append('style', v)
  for (const v of f.seasons) p.append('season', v)
  for (const v of f.laundry) p.append('laundry', v)
  if (f.favourites) p.set('fav', '1')
  if (f.sort !== 'recent') p.set('sort', f.sort)
  return p
}

/** Number of refinements in the filter sheet (not search, section or sort). */
export function countActiveFilters(f: WardrobeFilters): number {
  return (
    f.subcategories.length +
    f.colours.length +
    f.brands.length +
    f.occasions.length +
    f.styles.length +
    f.seasons.length +
    f.laundry.length +
    (f.favourites ? 1 : 0)
  )
}

export function clearRefinements(f: WardrobeFilters): WardrobeFilters {
  return { ...DEFAULT_FILTERS, q: f.q, section: f.section, sort: f.sort }
}

// ------------------------------------------------------------------ Search

export function normaliseText(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

function searchHaystack(item: ClothingItem, categories: CategoryIndex): string {
  return normaliseText(
    [
      item.name,
      item.brand,
      item.primary_colour,
      item.secondary_colour,
      item.material,
      item.pattern,
      item.size,
      item.description,
      item.notes,
      categories.byId.get(item.category_id)?.name,
      item.subcategory_id ? categories.byId.get(item.subcategory_id)?.name : '',
      ...item.occasions,
      ...item.style_tags,
      ...item.seasons,
    ]
      .filter(Boolean)
      .join(' ')
      .replace(/-/g, ' '),
  )
}

export function matchesSearch(item: ClothingItem, query: string, categories: CategoryIndex): boolean {
  const tokens = normaliseText(query).replace(/-/g, ' ').split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const hay = searchHaystack(item, categories)
  return tokens.every((t) => hay.includes(t))
}

// ------------------------------------------------------------------ Filter + sort

const anyOf = (selected: readonly string[], values: readonly (string | null)[]) =>
  selected.length === 0 || values.some((v) => v !== null && selected.includes(v))

/**
 * Apply search, section, refinements and sort. Within one facet values are
 * OR-ed (blue or black); across facets they are AND-ed (blue AND casual).
 */
export function applyWardrobeFilters(
  items: readonly ClothingItem[],
  f: WardrobeFilters,
  categories: CategoryIndex,
): ClothingItem[] {
  const sectionId = f.section === 'all' ? null : categories.bySlug.get(f.section)?.id ?? '__none__'

  const result = items.filter(
    (item) =>
      (sectionId === null || item.category_id === sectionId) &&
      anyOf(f.subcategories, [item.subcategory_id]) &&
      anyOf(f.colours, [item.primary_colour, item.secondary_colour]) &&
      anyOf(f.brands, [item.brand]) &&
      anyOf(f.occasions, item.occasions) &&
      anyOf(f.styles, item.style_tags) &&
      anyOf(f.seasons, item.seasons) &&
      anyOf(f.laundry, [item.laundry_status]) &&
      (!f.favourites || item.is_favourite) &&
      matchesSearch(item, f.q, categories),
  )

  return sortItems(result, f.sort, categories)
}

const byNewest = (a: ClothingItem, b: ClothingItem) => b.created_at.localeCompare(a.created_at)
const byName = (a: ClothingItem, b: ClothingItem) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })

export function sortItems(items: ClothingItem[], sort: SortKey, categories: CategoryIndex): ClothingItem[] {
  const list = [...items]
  switch (sort) {
    case 'recent':
      return list.sort(byNewest)
    case 'oldest':
      return list.sort((a, b) => a.created_at.localeCompare(b.created_at))
    case 'name':
      return list.sort(byName)
    case 'most-worn':
      return list.sort((a, b) => b.wear_count - a.wear_count || byName(a, b))
    case 'least-worn':
      return list.sort((a, b) => a.wear_count - b.wear_count || byName(a, b))
    case 'recently-worn':
      // Never-worn items go last.
      return list.sort((a, b) => (b.last_worn_on ?? '').localeCompare(a.last_worn_on ?? '') || byNewest(a, b))
    case 'category': {
      const order = (id: string | null) => (id ? categories.byId.get(id)?.sort_order ?? 999 : -1)
      return list.sort(
        (a, b) =>
          order(a.category_id) - order(b.category_id) ||
          order(a.subcategory_id) - order(b.subcategory_id) ||
          byName(a, b),
      )
    }
  }
}

/** Distinct values present in the wardrobe, for filter chips. */
export function facetValues(items: readonly ClothingItem[]) {
  const brands = new Set<string>()
  const colours = new Set<string>()
  for (const i of items) {
    if (i.brand) brands.add(i.brand)
    if (i.primary_colour) colours.add(i.primary_colour)
    if (i.secondary_colour) colours.add(i.secondary_colour)
  }
  return {
    brands: [...brands].sort((a, b) => a.localeCompare(b)),
    colours: [...colours],
  }
}
