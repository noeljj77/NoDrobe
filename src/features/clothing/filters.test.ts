import { describe, expect, it } from 'vitest'
import {
  DEFAULT_FILTERS,
  applyWardrobeFilters,
  clearRefinements,
  countActiveFilters,
  facetValues,
  filtersFromParams,
  filtersToParams,
  matchesSearch,
  type WardrobeFilters,
} from './filters'
import { indexCategories, type Category, type ClothingItem } from './types'

const cat = (id: string, slug: string, name: string, parent: string | null, sort = 0): Category => ({
  id, slug, name, parent_id: parent, sort_order: sort, user_id: null, created_at: '2026-01-01',
})

const categories = indexCategories([
  cat('tops', 'tops', 'Tops', null, 10),
  cat('bottoms', 'bottoms', 'Bottoms', null, 20),
  cat('tshirts', 't-shirts', 'T-shirts', 'tops', 10),
  cat('shirts', 'shirts', 'Shirts', 'tops', 30),
  cat('jeans', 'jeans', 'Jeans', 'bottoms', 10),
])

let n = 0
function item(over: Partial<ClothingItem>): ClothingItem {
  n += 1
  return {
    id: `item-${n}`, user_id: 'u', name: `Item ${n}`, category_id: 'tops', subcategory_id: null,
    image_path: null, thumbnail_path: null, back_image_path: null, back_thumbnail_path: null,
    original_image_path: null, back_original_image_path: null, primary_colour: null, secondary_colour: null, brand: null,
    size: null, material: null, pattern: null, purchase_price: null, purchase_date: null,
    seasons: [], occasions: [], style_tags: [], description: null, notes: null,
    laundry_status: 'clean', is_favourite: false, wear_count: 0, last_worn_on: null,
    created_at: `2026-12-0${n}T10:00:00Z`, updated_at: '2026-12-01', ...over,
  }
}

const tee = item({ name: 'White oversized tee', subcategory_id: 'tshirts', primary_colour: 'white', brand: 'Uniqlo', occasions: ['casual', 'college'], wear_count: 5, last_worn_on: '2026-12-05' })
const shirt = item({ name: 'Navy linen shirt', subcategory_id: 'shirts', primary_colour: 'navy', material: 'Linen', style_tags: ['smart-casual'], is_favourite: true, wear_count: 2, last_worn_on: '2026-12-07' })
const jeans = item({ name: 'Raw denim', category_id: 'bottoms', subcategory_id: 'jeans', primary_colour: 'blue', secondary_colour: 'navy', brand: "Levi's", laundry_status: 'in_laundry' })
const all = [tee, shirt, jeans]

const f = (over: Partial<WardrobeFilters>) => ({ ...DEFAULT_FILTERS, ...over })
const names = (list: ClothingItem[]) => list.map((i) => i.name)

describe('applyWardrobeFilters', () => {
  it('returns everything newest first by default', () => {
    expect(names(applyWardrobeFilters(all, DEFAULT_FILTERS, categories))).toEqual(['Raw denim', 'Navy linen shirt', 'White oversized tee'])
  })

  it('filters by section', () => {
    expect(names(applyWardrobeFilters(all, f({ section: 'bottoms' }), categories))).toEqual(['Raw denim'])
  })

  it('returns nothing for a section that has no category', () => {
    expect(applyWardrobeFilters(all, f({ section: 'footwear' }), categories)).toEqual([])
  })

  it('ORs values within a facet and ANDs across facets', () => {
    expect(applyWardrobeFilters(all, f({ colours: ['white', 'navy'] }), categories)).toHaveLength(3) // jeans have secondary navy
    expect(names(applyWardrobeFilters(all, f({ colours: ['white', 'navy'], section: 'tops', favourites: true }), categories))).toEqual(['Navy linen shirt'])
  })

  it('filters by laundry status, brand, occasion and style', () => {
    expect(names(applyWardrobeFilters(all, f({ laundry: ['in_laundry'] }), categories))).toEqual(['Raw denim'])
    expect(names(applyWardrobeFilters(all, f({ brands: ['Uniqlo'] }), categories))).toEqual(['White oversized tee'])
    expect(names(applyWardrobeFilters(all, f({ occasions: ['college'] }), categories))).toEqual(['White oversized tee'])
    expect(names(applyWardrobeFilters(all, f({ styles: ['smart-casual'] }), categories))).toEqual(['Navy linen shirt'])
  })

  it.each([
    ['most-worn', ['White oversized tee', 'Navy linen shirt', 'Raw denim']],
    ['least-worn', ['Raw denim', 'Navy linen shirt', 'White oversized tee']],
    ['recently-worn', ['Navy linen shirt', 'White oversized tee', 'Raw denim']],
    ['name', ['Navy linen shirt', 'Raw denim', 'White oversized tee']],
    ['oldest', ['White oversized tee', 'Navy linen shirt', 'Raw denim']],
    ['category', ['White oversized tee', 'Navy linen shirt', 'Raw denim']],
  ] as const)('sorts by %s', (sort, expected) => {
    expect(names(applyWardrobeFilters(all, f({ sort }), categories))).toEqual(expected)
  })
})

describe('matchesSearch', () => {
  it('matches across name, brand, material, category and tags', () => {
    expect(matchesSearch(tee, 'uniqlo', categories)).toBe(true)
    expect(matchesSearch(shirt, 'linen', categories)).toBe(true)
    expect(matchesSearch(jeans, 'jeans', categories)).toBe(true) // subcategory name
    expect(matchesSearch(shirt, 'smart casual', categories)).toBe(true) // tag with hyphen
  })
  it('requires every word to match, ignoring case and accents', () => {
    expect(matchesSearch(tee, 'WHITE tee', categories)).toBe(true)
    expect(matchesSearch(tee, 'white jeans', categories)).toBe(false)
    expect(matchesSearch(item({ name: 'Café blazer' }), 'cafe', categories)).toBe(true)
  })
  it('finds colours by their name or an everyday word for them', () => {
    const kurta = item({ name: 'Kurta', primary_colour: 'charcoal' })
    expect(matchesSearch(kurta, 'charcoal', categories)).toBe(true)
    expect(matchesSearch(kurta, 'dark grey', categories)).toBe(true)
    expect(matchesSearch(item({ name: 'Shirt', primary_colour: 'sky-blue' }), 'light blue', categories)).toBe(true)
    expect(matchesSearch(shirt, 'dark blue', categories)).toBe(true) // navy
    expect(matchesSearch(tee, 'dark grey', categories)).toBe(false)
  })
})

describe('URL state', () => {
  it('round-trips through search params, including commas in brand names', () => {
    const filters = f({ q: 'tee', section: 'tops', brands: ['Marks, Spencer'], colours: ['navy', 'white'], laundry: ['clean'], favourites: true, sort: 'most-worn' })
    expect(filtersFromParams(filtersToParams(filters))).toEqual(filters)
  })
  it('ignores invalid values', () => {
    const parsed = filtersFromParams(new URLSearchParams('section=hats&sort=random&laundry=dirty'))
    expect(parsed.section).toBe('all')
    expect(parsed.sort).toBe('recent')
    expect(parsed.laundry).toEqual([])
  })
  it('omits defaults from the URL', () => {
    expect(filtersToParams(DEFAULT_FILTERS).toString()).toBe('')
  })
})

describe('helpers', () => {
  it('counts and clears refinements but keeps search, section and sort', () => {
    const filters = f({ q: 'x', section: 'tops', sort: 'name', colours: ['navy'], favourites: true })
    expect(countActiveFilters(filters)).toBe(2)
    expect(clearRefinements(filters)).toEqual(f({ q: 'x', section: 'tops', sort: 'name' }))
  })
  it('collects facet values', () => {
    expect(facetValues(all)).toEqual({ brands: ["Levi's", 'Uniqlo'], colours: ['white', 'navy', 'blue'] })
  })
})
