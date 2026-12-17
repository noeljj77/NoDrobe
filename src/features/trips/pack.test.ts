import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import type { OutfitRole } from '@/features/outfits/types'
import type { Candidate } from '@/services/recommendation/engine'
import { planTrip, tripDates } from './pack'

let n = 0
function piece(name: string, role: OutfitRole, type: string, section: string, colour: string, over: Partial<ClothingItem> = {}): Candidate {
  const item = {
    id: `${type}-${++n}`, name, primary_colour: colour, secondary_colour: null, material: null, pattern: null,
    seasons: [], occasions: [], style_tags: [], laundry_status: 'clean', last_worn_on: null, ...over,
  } as unknown as ClothingItem
  return { item, role, type, section }
}

const wardrobe = () => {
  n = 0
  return [
    piece('White tee', 'top', 't-shirts', 'tops', 'white'),
    piece('Grey tee', 'top', 't-shirts', 'tops', 'grey'),
    piece('Navy tee', 'top', 't-shirts', 'tops', 'navy'),
    piece('Blue shirt', 'top', 'shirts', 'tops', 'light-blue'),
    piece('White shirt', 'top', 'shirts', 'tops', 'white'),
    piece('Olive polo', 'top', 'polo-shirts', 'tops', 'olive'),
    piece('Black jeans', 'bottom', 'jeans', 'bottoms', 'black'),
    piece('Blue jeans', 'bottom', 'jeans', 'bottoms', 'blue'),
    piece('Beige chinos', 'bottom', 'chinos', 'bottoms', 'beige'),
    piece('Navy chinos', 'bottom', 'chinos', 'bottoms', 'navy'),
    piece('White sneakers', 'footwear', 'sneakers', 'footwear', 'white'),
    piece('Brown loafers', 'footwear', 'loafers', 'footwear', 'brown'),
    piece('Black sneakers', 'footwear', 'sneakers', 'footwear', 'black'),
    piece('Dirty shirt', 'top', 'shirts', 'tops', 'white', { laundry_status: 'in_laundry' }),
  ]
}

describe('trip packing', () => {
  it('lists every day of the trip, up to three weeks', () => {
    expect(tripDates('2026-12-30', '2027-01-02')).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
    expect(tripDates('2027-01-01', '2027-03-01')).toHaveLength(21)
    expect(tripDates('2027-01-02', '2027-01-01')).toEqual([])
  })

  it('dresses each day differently from clean clothes, sharing pieces between days', () => {
    const days = tripDates('2027-01-01', '2027-01-05').map((date) => ({ date, occasion: 'casual' }))
    const plan = planTrip({ candidates: wardrobe(), days, seed: 7 })
    expect(plan.days.every((d) => d.outfit)).toBe(true)
    expect(new Set(plan.days.map((d) => d.outfit!.key)).size).toBe(5)
    const all = plan.days.flatMap((d) => d.outfit!.pieces.map((p) => p.item.id))
    expect(plan.pieces.length).toBeLessThan(all.length)
    expect(plan.pieces.reduce((t, p) => t + p.days, 0)).toBe(all.length)
    expect(plan.pieces.some((p) => p.days > 1)).toBe(true)
    expect(plan.pieces.map((p) => p.candidate.item.name)).not.toContain('Dirty shirt')
    // Nothing worn too often: tops at most twice, bottoms three times
    for (const p of plan.pieces) {
      if (p.candidate.role === 'top') expect(p.days).toBeLessThanOrEqual(2)
      if (p.candidate.role === 'bottom') expect(p.days).toBeLessThanOrEqual(3)
    }
    // Fewer bottoms and shoes than days
    expect(plan.pieces.filter((p) => p.candidate.role === 'bottom').length).toBeLessThan(5)
    expect(plan.pieces.filter((p) => p.candidate.role === 'footwear').length).toBeLessThan(5)
  })

  it('asking again for one day changes only that day', () => {
    const days = tripDates('2027-01-01', '2027-01-03').map((date) => ({ date, occasion: 'casual' }))
    const a = planTrip({ candidates: wardrobe(), days, seed: 3 })
    const b = planTrip({ candidates: wardrobe(), days, seed: 3, rerolls: { '2027-01-03': 1 } })
    expect(b.days[0]!.outfit!.key).toBe(a.days[0]!.outfit!.key)
    expect(b.days[1]!.outfit!.key).toBe(a.days[1]!.outfit!.key)
  })

  it('says why a day has no outfit', () => {
    const plan = planTrip({ candidates: wardrobe().filter((c) => c.role !== 'bottom'), days: [{ date: '2027-01-01', occasion: 'casual' }], seed: 1 })
    expect(plan.days[0]!.outfit).toBeNull()
    expect(plan.days[0]!.message).toMatch(/bottoms/i)
  })

  it('packs without shoes for someone who has none yet', () => {
    const plan = planTrip({ candidates: wardrobe().filter((c) => c.role !== 'footwear'), days: [{ date: '2027-01-01', occasion: 'casual' }], seed: 1 })
    expect(plan.days[0]!.outfit).not.toBeNull()
  })
})

describe('another outfit for a day', () => {
  it('gives a different outfit each time, then starts again', () => {
    const days = [{ date: '2027-01-01', occasion: 'casual' }]
    const keys = [0, 1, 2].map((r) => planTrip({ candidates: wardrobe(), days, seed: 5, rerolls: { '2027-01-01': r } }).days[0]!.outfit!.key)
    expect(new Set(keys).size).toBe(3)
  })
})
