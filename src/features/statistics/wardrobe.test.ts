import { describe, expect, it } from 'vitest'
import { indexCategories, type Category, type ClothingItem } from '@/features/clothing/types'
import type { OutfitWithItems } from '@/features/outfits/types'
import { computeWardrobe } from './wardrobe'

const cat = (id: string, sort: number): Category => ({ id, slug: id, name: id.charAt(0).toUpperCase() + id.slice(1), parent_id: null, sort_order: sort, user_id: null, created_at: '2026-01-01' })
const categories = indexCategories([cat('tops', 10), cat('bottoms', 20), cat('footwear', 30)])

const item = (over: Partial<ClothingItem>) =>
  ({ id: Math.random().toString(36), category_id: 'tops', primary_colour: null, brand: null, purchase_price: null, ...over }) as ClothingItem
const outfit = (created: string) => ({ id: created, created_at: created }) as unknown as OutfitWithItems

const items = [
  item({ category_id: 'tops', primary_colour: 'white', brand: 'Zara', purchase_price: 1990 }),
  item({ category_id: 'tops', primary_colour: 'navy', brand: 'zara ', purchase_price: 2490.5 }),
  item({ category_id: 'tops', primary_colour: 'white', brand: 'Uniqlo' }),
  item({ category_id: 'footwear', primary_colour: 'white', brand: 'Nike', purchase_price: 7995 }),
  item({ category_id: 'bottoms' }),
]

describe('wardrobe statistics', () => {
  const stats = computeWardrobe({
    items,
    outfits: [outfit('2026-12-02T10:00:00Z'), outfit('2026-12-05T10:00:00Z'), outfit('2026-10-01T10:00:00Z'), outfit('2025-06-01T10:00:00Z')],
    categories,
    colourLabel: (c) => c.charAt(0).toUpperCase() + c.slice(1),
    today: '2026-12-09',
  })

  it('totals size and recorded value, counting unpriced pieces', () => {
    expect(stats).toMatchObject({ size: 5, value: 12475.5, priced: 3, unpriced: 2, outfits: 4 })
  })

  it('splits pieces by section in wardrobe order and by colour', () => {
    expect(stats.sections.map((s) => [s.label, s.count])).toEqual([['Tops', 3], ['Bottoms', 1], ['Footwear', 1]])
    expect(stats.colours.map((c) => [c.label, c.count])).toEqual([['White', 3], ['Navy', 1]])
    expect(stats.noColour).toBe(1)
  })

  it('merges brand spellings and ranks by pieces', () => {
    expect(stats.brands[0]).toEqual({ brand: 'Zara', pieces: 2, value: 4480.5 })
    expect(stats.brands.map((b) => b.brand)).toEqual(['Zara', 'Nike', 'Uniqlo'])
    expect(stats.noBrand).toBe(1)
  })

  it('counts outfits created per month over the last year, from the first one', () => {
    // June 2025 is more than a year ago; October is the first month in range with an outfit
    expect(stats.outfitMonths.map((m) => m.month)).toEqual(['2026-10', '2026-11', '2026-12'])
    expect(stats.outfitMonths.at(-1)).toEqual({ month: '2026-12', count: 2 })
    expect(stats.outfitMonths.find((m) => m.month === '2026-10')?.count).toBe(1)
  })
})
