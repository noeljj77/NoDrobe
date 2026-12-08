import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import { computeOverview, recentlyAdded, recentlyWorn } from './overview'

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
