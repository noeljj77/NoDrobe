import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import { computeOverview, notWornLately, recentlyAdded, recentlyWorn, restingFor } from './overview'

const item = (id: string, over: Partial<ClothingItem>) =>
  ({ id, is_favourite: false, laundry_status: 'clean', last_worn_on: null, created_at: '2026-12-01', updated_at: '2026-12-01', ...over }) as ClothingItem

const items = [
  item('a', { is_favourite: true, created_at: '2026-12-03' }),
  item('b', { laundry_status: 'worn', last_worn_on: '2026-12-08', created_at: '2026-12-01' }),
  item('c', { laundry_status: 'in_laundry', last_worn_on: '2026-12-09', created_at: '2026-12-05' }),
]

describe('home overview', () => {
  it('counts from real records', () => {
    expect(computeOverview(items)).toEqual({ total: 3, favourites: 1, clean: 1, worn: 1, inLaundry: 1 })
    expect(computeOverview([])).toEqual({ total: 0, favourites: 0, clean: 0, worn: 0, inLaundry: 0 })
  })
  it('orders recently added and recently worn', () => {
    expect(recentlyAdded(items).map((i) => i.id)).toEqual(['c', 'a', 'b'])
    expect(recentlyWorn(items).map((i) => i.id)).toEqual(['c', 'b'])
  })
})

describe('not worn lately', () => {
  const pieces = [
    item('coat', { name: 'Coat', last_worn_on: '2026-08-01', created_at: '2026-01-01T10:00:00Z' }),
    item('scarf', { name: 'Scarf', last_worn_on: null, created_at: '2026-09-20T10:00:00Z' }),
    item('tee', { name: 'Tee', last_worn_on: '2026-12-10', created_at: '2026-01-01T10:00:00Z' }),
    item('shirt', { name: 'Shirt', laundry_status: 'in_laundry', last_worn_on: '2026-06-01', created_at: '2026-01-01T10:00:00Z' }),
  ]

  it('lists pieces resting at least that long, longest first, counting from when unworn ones were added', () => {
    const resting = notWornLately(pieces, '2026-12-17', 60)
    expect(resting.map((p) => [p.item.id, p.days, p.neverWorn])).toEqual([
      ['coat', 138, false],
      ['scarf', 88, true],
    ])
    expect(notWornLately(pieces, '2026-12-17', 90).map((p) => p.item.id)).toEqual(['coat'])
  })

  it('says how long in words', () => {
    expect(restingFor(9)).toBe('9 days')
    expect(restingFor(30)).toBe('4 weeks')
    expect(restingFor(88)).toBe('2 months')
    expect(restingFor(400)).toBe('over a year')
  })
})
