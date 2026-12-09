import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import { groupLaundry, parseReminder, reminderCount } from './laundry'

const item = (name: string, status: ClothingItem['laundry_status'], over: Partial<ClothingItem> = {}) =>
  ({ id: name, name, laundry_status: status, last_worn_on: null, updated_at: '2026-12-01T00:00:00Z', ...over }) as ClothingItem

describe('laundry', () => {
  const items = [
    item('tee', 'worn', { last_worn_on: '2026-12-08' }),
    item('shirt', 'worn', { last_worn_on: '2026-12-09' }),
    item('jeans', 'in_laundry', { updated_at: '2026-12-05T00:00:00Z' }),
    item('socks', 'in_laundry', { updated_at: '2026-12-02T00:00:00Z' }),
    item('chinos', 'clean'),
  ]

  it('groups worn and in-laundry pieces', () => {
    const { worn, inLaundry } = groupLaundry(items)
    expect(worn.map((i) => i.name)).toEqual(['shirt', 'tee'])
    expect(inLaundry.map((i) => i.name)).toEqual(['socks', 'jeans'])
  })

  it('reminds only when enabled and over the threshold, counting the laundry only', () => {
    expect(reminderCount(items, { enabled: false, threshold: 1 })).toBe(0)
    expect(reminderCount(items, { enabled: true, threshold: 2 })).toBe(2)
    expect(reminderCount(items, { enabled: true, threshold: 3 })).toBe(0)
  })

  it('reads stored settings defensively', () => {
    expect(parseReminder(null)).toEqual({ enabled: false, threshold: 5 })
    expect(parseReminder({ enabled: true, threshold: 8 })).toEqual({ enabled: true, threshold: 8 })
    expect(parseReminder({ enabled: 'yes', threshold: 900 })).toEqual({ enabled: false, threshold: 5 })
  })
})
