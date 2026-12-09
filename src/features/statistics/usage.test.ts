import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import type { OutfitWithItems } from '@/features/outfits/types'
import { computeUsage, monthSpan, rangeStart } from './usage'

const item = (id: string, created = '2026-01-01T00:00:00Z') =>
  ({ id, name: id, created_at: created, last_worn_on: null, category_id: id === 'jeans' ? 'bottoms' : id === 'shoes' ? 'footwear' : 'tops' }) as unknown as ClothingItem
const outfit = (id: string, ids: string[], fav = false) =>
  ({ id, name: id, is_favourite: fav, outfit_items: ids.map((i, p) => ({ clothing_item_id: i, item_role: 'top', position: p })) }) as unknown as OutfitWithItems

const items = [item('tee'), item('jeans'), item('shoes'), item('shirt'), item('new-coat', '2026-12-05T00:00:00Z')]
const outfits = [outfit('Weekend', ['tee', 'jeans', 'shoes'], true), outfit('Office', ['shirt', 'jeans', 'shoes'])]
const day = (date: string, ids: string[], outfitId: string | null = null) => ids.map((id) => ({ clothing_item_id: id, outfit_id: outfitId, worn_on: date }))
const wear = [
  ...day('2026-12-01', ['tee', 'jeans', 'shoes'], 'Weekend'),
  ...day('2026-12-03', ['tee', 'jeans', 'shoes'], 'Weekend'),
  ...day('2026-12-06', ['shirt', 'jeans', 'shoes']),
  ...day('2026-06-10', ['shirt']),
]

describe('usage statistics', () => {
  const stats = computeUsage({ items, outfits, wear, range: '30d', today: '2026-12-09' })

  it('counts wears, days and wardrobe share in the range', () => {
    expect(stats.wears).toBe(9)
    expect(stats.daysLogged).toBe(3)
    expect(stats.piecesWorn).toBe(4)
    expect(stats.wardrobeShare).toBeCloseTo(4 / 5)
    expect(stats.sectionWears).toEqual([
      { categoryId: 'bottoms', wears: 3 },
      { categoryId: 'footwear', wears: 3 },
      { categoryId: 'tops', wears: 3 },
    ])
  })

  it('ranks most worn and lists never-worn pieces owned for the whole range', () => {
    expect(stats.mostWorn.slice(0, 2).map((x) => [x.item.id, x.count])).toEqual([['jeans', 3], ['shoes', 3]])
    // The coat was bought inside the 30 days, so it isn't "never worn" for this range
    expect(stats.neverWorn).toEqual([])
    // tee 2, jeans 3, shoes 3, shirt 1 (average 2.25): only the shirt is rarely worn, and it isn't in the top 5
    expect(stats.leastWorn).toEqual([])
    const wider = computeUsage({ items: [...items, item('cap'), item('belt'), item('scarf')], outfits, wear: [...wear, ...day('2026-12-07', ['cap', 'belt', 'scarf'])], range: '30d', today: '2026-12-09' })
    expect(wider.leastWorn.map((x) => x.item.id)).toEqual(['scarf', 'shirt'])
    const all = computeUsage({ items, outfits, wear, range: 'all', today: '2026-12-09' })
    expect(all.neverWorn.map((i) => i.id)).toEqual(['new-coat'])
  })

  it('finds combinations worn together more than once and names saved outfits', () => {
    expect(stats.combinations).toHaveLength(1)
    expect(stats.combinations[0]).toMatchObject({ count: 2, outfit: { id: 'Weekend' } })
  })

  it('counts days each favourite outfit was worn', () => {
    expect(stats.favourites.map((f) => [f.outfit.id, f.days])).toEqual([['Weekend', 2]])
  })

  it('buckets by month across the range', () => {
    const year = computeUsage({ items, outfits, wear, range: '365d', today: '2026-12-09' })
    expect(year.months.at(-1)).toEqual({ month: '2026-12', days: 3, wears: 9 })
    expect(year.months.find((m) => m.month === '2026-06')).toEqual({ month: '2026-06', days: 1, wears: 1 })
    expect(year.months).toHaveLength(12)
  })

  it('computes range starts and month spans', () => {
    expect(rangeStart('30d', '2026-12-09')).toBe('2026-11-10')
    expect(rangeStart('all', '2026-12-09')).toBeNull()
    expect(monthSpan('2026-11-20', '2027-02-01')).toEqual(['2026-11', '2026-12', '2027-01', '2027-02'])
  })
})
