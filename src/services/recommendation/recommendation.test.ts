import { describe, expect, it } from 'vitest'
import type { ClothingItem } from '@/features/clothing/types'
import type { OutfitRole } from '@/features/outfits/types'
import { classifyHarmony, colourScore, pairScore } from './colour'
import { comboKey, recommend, replacePiece, scoreOutfit, type Candidate, type EngineInput } from './engine'
import { createRng, pickWeighted } from './random'
import { categoryScore, occasionFit, weatherFit } from './rules'

let n = 0
function piece(name: string, role: OutfitRole, type: string, section: string, over: Partial<ClothingItem> = {}): Candidate {
  const item = {
    id: `${type}-${++n}`, name, primary_colour: null, secondary_colour: null, material: null, pattern: null,
    seasons: [], occasions: [], style_tags: [], laundry_status: 'clean', last_worn_on: null, ...over,
  } as unknown as ClothingItem
  return { item, role, type, section }
}

const wardrobe = () => {
  n = 0
  return [
    piece('White tee', 'top', 't-shirts', 'tops', { primary_colour: 'white' }),
    piece('Navy oxford', 'top', 'shirts', 'tops', { primary_colour: 'navy' }),
    piece('Red hoodie', 'top', 'hoodies', 'tops', { primary_colour: 'red' }),
    piece('Beige chinos', 'bottom', 'chinos', 'bottoms', { primary_colour: 'beige' }),
    piece('Black jeans', 'bottom', 'jeans', 'bottoms', { primary_colour: 'black' }),
    piece('Grey shorts', 'bottom', 'shorts', 'bottoms', { primary_colour: 'grey' }),
    piece('Charcoal trousers', 'bottom', 'formal-trousers', 'bottoms', { primary_colour: 'grey' }),
    piece('White sneakers', 'footwear', 'sneakers', 'footwear', { primary_colour: 'white' }),
    piece('Brown oxfords', 'footwear', 'formal-shoes', 'footwear', { primary_colour: 'brown' }),
    piece('Running shoes', 'footwear', 'running-shoes', 'footwear', { primary_colour: 'blue' }),
    piece('Navy blazer', 'outerwear', 'blazers', 'outerwear', { primary_colour: 'navy' }),
    piece('Wool coat', 'outerwear', 'coats', 'outerwear', { primary_colour: 'cream', material: 'Wool' }),
    piece('Steel watch', 'accessory', 'watches', 'accessories', { primary_colour: 'grey' }),
    piece('Brown belt', 'accessory', 'belts', 'accessories', { primary_colour: 'brown' }),
    piece('Black cap', 'accessory', 'caps', 'accessories', { primary_colour: 'black' }),
  ]
}

const input = (over: Partial<EngineInput> = {}): EngineInput => ({ candidates: wardrobe(), prefs: {}, today: '2026-12-09', seed: 42, ...over })
const ok = (r: ReturnType<typeof recommend>) => {
  if (!r.ok) throw new Error(r.message)
  return r.recommendation
}
const types = (pieces: Candidate[]) => pieces.map((p) => p.type)

describe('random', () => {
  it('is deterministic for a seed and varies across seeds', () => {
    expect(ok(recommend(input())).key).toBe(ok(recommend(input())).key)
    const keys = new Set(Array.from({ length: 12 }, (_, i) => ok(recommend(input({ seed: i }))).key))
    expect(keys.size).toBeGreaterThan(3)
  })

  it('pickWeighted respects weights', () => {
    const rng = createRng(1)
    const counts = { a: 0, b: 0 }
    for (let i = 0; i < 1000; i++) counts[pickWeighted(rng, ['a', 'b'] as const, (x) => (x === 'a' ? 9 : 1))!]++
    expect(counts.a).toBeGreaterThan(800)
  })
})

describe('colour', () => {
  it('scores pairs', () => {
    expect(pairScore('white', 'beige')).toBeGreaterThan(0.9)
    expect(pairScore('red', 'pink')).toBeLessThan(0.3)
    expect(pairScore('black', 'navy')).toBeLessThan(pairScore('white', 'navy'))
    expect(colourScore(['white', 'beige', 'brown'])).toBeGreaterThan(colourScore(['red', 'pink', 'orange']))
  })

  it('classifies harmonies', () => {
    expect(classifyHarmony(['white', 'beige', 'black'])).toBe('neutral')
    expect(classifyHarmony(['white', 'red', 'black'])).toBe('accent')
    expect(classifyHarmony(['blue', 'navy'])).toBe('monochrome')
    expect(classifyHarmony(['blue', 'orange'])).toBe('complementary')
    expect(classifyHarmony(['red', 'orange', 'white'])).toBe('analogous')
  })
})

describe('rules', () => {
  it('rejects impossible combinations', () => {
    const w = wardrobe()
    const by = (name: string) => w.find((c) => c.item.name === name)!
    expect(categoryScore([by('Navy oxford'), by('Grey shorts'), by('Brown oxfords')])).toBeNull()
    expect(categoryScore([by('Red hoodie'), by('Charcoal trousers'), by('White sneakers')])).toBeNull()
    expect(categoryScore([by('White tee'), by('Black jeans'), by('White sneakers')])).toBe(1)
    // Shorts have belt loops, so a belt is fine
    expect(categoryScore([by('White tee'), by('Grey shorts'), by('White sneakers'), by('Brown belt')])).not.toBeNull()
  })

  it('knows occasions and weather', () => {
    const w = wardrobe()
    const by = (name: string) => w.find((c) => c.item.name === name)!
    expect(occasionFit(by('Charcoal trousers'), 'formal')).toBeGreaterThan(occasionFit(by('Black jeans'), 'formal'))
    expect(weatherFit(by('Wool coat'), 'cold')).toBe(1)
    expect(weatherFit(by('Wool coat'), 'hot')).toBeLessThan(0.2)
    expect(weatherFit(by('Grey shorts'), 'hot')).toBe(1)
  })
})

describe('recommend', () => {
  it('makes a complete outfit and explains it', () => {
    const rec = ok(recommend(input()))
    const roles = rec.pieces.map((p) => p.role)
    expect(roles).toEqual(expect.arrayContaining(['top', 'bottom', 'footwear']))
    expect(rec.score).toBeGreaterThan(40)
    expect(rec.summary).toMatch(/^Suggested because /)
    expect(rec.title).toContain(' + ')
  })

  it('never suggests something in the laundry', () => {
    const candidates = wardrobe().map((c) => (c.role === 'footwear' && c.type !== 'sneakers' ? { ...c, item: { ...c.item, laundry_status: 'in_laundry' as const } } : c))
    for (let seed = 0; seed < 20; seed++) {
      const rec = ok(recommend(input({ candidates, seed })))
      expect(rec.pieces.find((p) => p.role === 'footwear')!.type).toBe('sneakers')
    }
  })

  it('dresses up for formal occasions', () => {
    for (let seed = 0; seed < 10; seed++) {
      const rec = ok(recommend(input({ seed, prefs: { occasion: 'formal' } })))
      expect(types(rec.pieces)).toContain('formal-shoes')
      expect(types(rec.pieces)).not.toContain('shorts')
      expect(types(rec.pieces)).not.toContain('caps')
    }
  })

  it('layers up for the cold and skips outerwear in the heat', () => {
    for (let seed = 0; seed < 10; seed++) {
      expect(ok(recommend(input({ seed, prefs: { weather: 'cold' } }))).pieces.some((p) => p.role === 'outerwear')).toBe(true)
      expect(ok(recommend(input({ seed, prefs: { weather: 'hot' } }))).pieces.some((p) => p.role === 'outerwear')).toBe(false)
    }
  })

  it('builds around a colour and honours a harmony', () => {
    for (let seed = 0; seed < 10; seed++) {
      const rec = ok(recommend(input({ seed, prefs: { colour: 'navy' } })))
      expect(rec.pieces.some((p) => p.item.primary_colour === 'navy')).toBe(true)
      expect(ok(recommend(input({ seed, prefs: { harmony: 'neutral' } }))).harmony).toBe('neutral')
    }
  })

  it('avoids repeating what was just shown', () => {
    const first = ok(recommend(input()))
    const second = ok(recommend(input({ exclude: new Set([first.key]) })))
    expect(second.key).not.toBe(first.key)
  })

  it('prefers pieces not worn recently, unless history is ignored', () => {
    const candidates = wardrobe().map((c) => (c.item.name === 'White tee' ? { ...c, item: { ...c.item, last_worn_on: '2026-12-09' } } : c))
    const withHistory = Array.from({ length: 15 }, (_, seed) => ok(recommend(input({ candidates, seed }))))
    const ignoring = Array.from({ length: 15 }, (_, seed) => ok(recommend(input({ candidates, seed, prefs: { ignoreHistory: true } }))))
    const count = (recs: typeof withHistory) => recs.filter((r) => r.pieces.some((p) => p.item.name === 'White tee')).length
    expect(count(withHistory)).toBeLessThan(count(ignoring))
  })

  it('penalises combinations suggested before and flags saved ones', () => {
    const rec = ok(recommend(input()))
    const history = { generated: new Set([rec.key]), worn: new Set<string>(), saved: new Map([[rec.key, 'Monday look']]) }
    const fresh = scoreOutfit(rec.pieces, input())!
    const seen = scoreOutfit(rec.pieces, input({ history }))!
    expect(seen.total).toBeLessThan(fresh.total)
    const again = ok(recommend(input({ history, prefs: { ignoreHistory: true } })))
    if (again.key === rec.key) expect(again.notes.join(' ')).toContain('Monday look')
  })

  it('without any shoes yet, suggests outfits without them', () => {
    const noShoes = wardrobe().filter((c) => c.role !== 'footwear')
    const rec = ok(recommend(input({ candidates: noShoes })))
    expect(rec.partial).toBe(false)
    expect(rec.pieces.map((p) => p.role)).toEqual(expect.arrayContaining(['top', 'bottom']))
    expect(rec.notes.join(' ')).toContain('Add shoes to your wardrobe')
  })

  it('explains what is missing, or builds a partial outfit when asked', () => {
    const shoesWashing = wardrobe().map((c) => (c.role === 'footwear' ? { ...c, item: { ...c.item, laundry_status: 'in_laundry' as const } } : c))
    const r = recommend(input({ candidates: shoesWashing }))
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.message).toBe('All your footwear is in the laundry.')
    const partial = ok(recommend(input({ candidates: shoesWashing, prefs: { allowPartial: true } })))
    expect(partial.partial).toBe(true)
    expect(partial.missing).toEqual(['footwear'])
  })

  it('says when everything of a kind is in the laundry', () => {
    const candidates = wardrobe().map((c) => (c.role === 'bottom' ? { ...c, item: { ...c.item, laundry_status: 'in_laundry' as const } } : c))
    const r = recommend(input({ candidates }))
    expect(r.ok || r.message).toBe('All your bottoms are in the laundry.')
  })
})

describe('explanations', () => {
  it('admits when the wardrobe can only get close', () => {
    const casualOnly = wardrobe().filter((c) => !['formal-shoes', 'formal-trousers', 'blazers', 'shirts', 'coats'].includes(c.type))
    const rec = ok(recommend(input({ candidates: casualOnly, prefs: { occasion: 'formal' } })))
    expect(rec.notes.join(' ')).toContain('closest match')
  })

  it('lists names naturally and leaves shoes out of laundry notes', () => {
    const candidates = wardrobe().map((c) => ({ ...c, item: { ...c.item, laundry_status: 'worn' as const } }))
    const rec = ok(recommend(input({ candidates, prefs: { accessories: false } })))
    const note = rec.notes.find((n) => n.includes('since the last wash'))!
    expect(note).toMatch(/^[^,]+ and [^,]+ have been worn/)
    expect(note).not.toMatch(/sneakers|oxfords|Running/)
  })
})

describe('replacePiece', () => {
  it('swaps only the chosen slot and keeps finding new options', () => {
    const rec = ok(recommend(input()))
    const before = rec.pieces.find((p) => p.role === 'top')!
    const swapped = replacePiece(rec, 'top', input({ seed: 7 }))
    expect(swapped.ok).toBe(true)
    if (!swapped.ok) return
    const after = swapped.recommendation
    expect(after.pieces.find((p) => p.role === 'top')!.item.id).not.toBe(before.item.id)
    const rest = (r: typeof rec) => comboKey(r.pieces.filter((p) => p.role !== 'top').map((p) => p.item.id))
    expect(rest(after)).toBe(rest(rec))
  })

  it('reports when there is nothing else to swap in', () => {
    const rec = ok(recommend(input()))
    const tops = wardrobe().filter((c) => c.role === 'top').map((c) => c.item.id)
    const r = replacePiece(rec, 'top', input(), new Set(tops))
    expect(r.ok).toBe(false)
  })
})
