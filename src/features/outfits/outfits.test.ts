import { describe, expect, it } from 'vitest'
import { indexCategories, type Category, type ClothingItem } from '@/features/clothing/types'
import { uniqueOutfitName, nextSuggestedRole, orderSelection, paletteOf, placeItem, removeItem, selectionFromOutfit, suggestOutfitName } from './builder'
import { applyOutfitFilters, DEFAULT_OUTFIT_FILTERS, outfitFiltersFromParams, outfitFiltersToParams } from './filters'
import { roleForItem } from './roles'
import { outfitFormSchema, EMPTY_OUTFIT_FORM, parseTags } from './schema'
import type { OutfitWithItems, Selection } from './types'

const cat = (id: string, slug: string, parent: string | null): Category => ({
  id, slug, name: slug, parent_id: parent, sort_order: 0, user_id: null, created_at: '',
})
const categories = indexCategories([
  cat('tops', 'tops', null), cat('bottoms', 'bottoms', null), cat('acc', 'accessories', null),
  cat('trad', 'traditional', null), cat('kurtas', 'kurtas', 'trad'), cat('dhoti', 'dhoti-mundu', 'trad'), cat('othertrad', 'other-traditional-wear', 'trad'),
])
const item = (id: string, over: Partial<ClothingItem> = {}) =>
  ({ id, name: id, brand: null, category_id: 'tops', subcategory_id: null, primary_colour: null, ...over }) as ClothingItem

describe('roleForItem', () => {
  it('maps sections and traditional types to outfit roles', () => {
    expect(roleForItem(item('a'), categories)).toBe('top')
    expect(roleForItem(item('b', { category_id: 'acc' }), categories)).toBe('accessory')
    expect(roleForItem(item('c', { category_id: 'trad', subcategory_id: 'kurtas' }), categories)).toBe('top')
    expect(roleForItem(item('d', { category_id: 'trad', subcategory_id: 'dhoti' }), categories)).toBe('bottom')
    expect(roleForItem(item('e', { category_id: 'trad', subcategory_id: 'othertrad' }), categories)).toBe('full_body')
  })
})

describe('builder', () => {
  const base: Selection[] = [
    { itemId: 'shoe', role: 'footwear' },
    { itemId: 'tee', role: 'top' },
    { itemId: 'jeans', role: 'bottom' },
  ]

  it('orders pieces top to toe', () => {
    expect(orderSelection(base).map((s) => s.role)).toEqual(['top', 'bottom', 'footwear'])
  })

  it('replaces the piece in a single slot', () => {
    expect(placeItem(base, 'top', 'shirt').map((s) => s.itemId)).toEqual(['shirt', 'jeans', 'shoe'])
  })

  it('replaces a specific piece, even in a multi slot', () => {
    const withAcc = placeItem(placeItem(base, 'accessory', 'watch'), 'accessory', 'belt')
    expect(withAcc.filter((s) => s.role === 'accessory').map((s) => s.itemId)).toEqual(['watch', 'belt'])
    const swapped = placeItem(withAcc, 'accessory', 'cap', 'watch')
    expect(swapped.filter((s) => s.role === 'accessory').map((s) => s.itemId)).toEqual(['cap', 'belt'])
  })

  it('moves an item instead of adding it twice', () => {
    const moved = placeItem(base, 'other', 'tee')
    expect(moved.filter((s) => s.itemId === 'tee')).toEqual([{ itemId: 'tee', role: 'other' }])
  })

  it('removes and restores from saved rows', () => {
    expect(removeItem(base, 'tee')).toHaveLength(2)
    expect(selectionFromOutfit([{ clothing_item_id: 'b', item_role: 'bottom', position: 1 }, { clothing_item_id: 'a', item_role: 'top', position: 0 }]))
      .toEqual([{ itemId: 'a', role: 'top' }, { itemId: 'b', role: 'bottom' }])
  })

  it('suggests the next core slot', () => {
    expect(nextSuggestedRole([])).toBe('top')
    expect(nextSuggestedRole([{ itemId: 't', role: 'top' }])).toBe('bottom')
    expect(nextSuggestedRole(base)).toBeNull()
    expect(nextSuggestedRole([{ itemId: 's', role: 'full_body' }])).toBe('footwear')
  })

  it('derives the palette and a name', () => {
    const map = new Map([['tee', item('tee', { primary_colour: 'navy' })], ['jeans', item('jeans', { primary_colour: 'white' })], ['shoe', item('shoe', { primary_colour: 'navy' })]])
    const palette = paletteOf(orderSelection(base), map)
    expect(palette).toEqual(['navy', 'white'])
    expect(suggestOutfitName(palette, 'casual')).toBe('Navy & white casual')
    expect(suggestOutfitName(['black'], '')).toBe('Black outfit')
    expect(suggestOutfitName([], 'date')).toBe('Date outfit')
    expect(suggestOutfitName([], '')).toBe('')
  })
})

describe('outfit filters', () => {
  const o = (id: string, over: Partial<OutfitWithItems>): OutfitWithItems =>
    ({ id, name: id, description: null, occasion: null, style: null, tags: [], colour_palette: [], is_favourite: false, rating: null, created_at: '2026-12-01', outfit_items: [], ...over }) as OutfitWithItems
  const items = new Map([['tee', item('tee', { name: 'Linen shirt', brand: 'Uniqlo' })]])
  const list = [
    o('Office', { occasion: 'formal', rating: 4, created_at: '2026-12-02' }),
    o('Weekend', { occasion: 'casual', is_favourite: true, rating: 5, created_at: '2026-12-01', outfit_items: [{ clothing_item_id: 'tee', item_role: 'top', position: 0 }] }),
    o('Gym', { style: 'sporty', created_at: '2026-12-03' }),
  ]
  const run = (f: Partial<typeof DEFAULT_OUTFIT_FILTERS>) => applyOutfitFilters(list, { ...DEFAULT_OUTFIT_FILTERS, ...f }, items).map((x) => x.name)

  it('filters by occasion, style, favourites and search (including piece names)', () => {
    expect(run({ occasions: ['formal', 'casual'] })).toEqual(['Office', 'Weekend'])
    expect(run({ styles: ['sporty'] })).toEqual(['Gym'])
    expect(run({ favourites: true })).toEqual(['Weekend'])
    expect(run({ q: 'uniqlo' })).toEqual(['Weekend'])
  })
  it('sorts by date and rating (unrated last)', () => {
    expect(run({})).toEqual(['Gym', 'Office', 'Weekend'])
    expect(run({ sort: 'rating' })).toEqual(['Weekend', 'Office', 'Gym'])
  })
  it('round-trips through the URL', () => {
    const f = { ...DEFAULT_OUTFIT_FILTERS, q: 'x', occasions: ['date'], favourites: true, sort: 'rating' as const }
    expect(outfitFiltersFromParams(outfitFiltersToParams(f))).toEqual(f)
  })
})

describe('outfit form', () => {
  it('needs a name', () => {
    expect(outfitFormSchema.safeParse(EMPTY_OUTFIT_FORM).success).toBe(false)
    expect(outfitFormSchema.safeParse({ ...EMPTY_OUTFIT_FORM, name: 'Office' }).success).toBe(true)
  })
  it('parses comma-separated tags without duplicates', () => {
    expect(parseTags(' rainy day, Rainy Day ,,  layered ', ['summer'])).toEqual(['summer', 'rainy day', 'layered'])
  })
})

describe('uniqueOutfitName', () => {
  it('numbers a name that is already taken', () => {
    expect(uniqueOutfitName('Navy look', ['Weekend'])).toBe('Navy look')
    expect(uniqueOutfitName('Navy look', ['navy look', 'Navy look 2'])).toBe('Navy look 3')
  })
})
