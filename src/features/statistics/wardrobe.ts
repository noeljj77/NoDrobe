import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import type { OutfitWithItems } from '@/features/outfits/types'
import { monthSpan } from './usage'

export interface Share<K> {
  key: K
  label: string
  count: number
}

export interface BrandShare {
  brand: string
  pieces: number
  /** Sum of recorded purchase prices for this brand's pieces. */
  value: number
}

export interface WardrobeStats {
  size: number
  /** Sum of recorded purchase prices. */
  value: number
  priced: number
  unpriced: number
  /** Pieces per section, in the wardrobe's own order. */
  sections: Share<string>[]
  /** Pieces per main colour, most first; pieces without a colour are counted in `noColour`. */
  colours: Share<string>[]
  noColour: number
  /** Top brands by pieces (spellings merged case-insensitively). */
  brands: BrandShare[]
  noBrand: number
  outfits: number
  /** Outfits created per month, from the first month with one, at most the last 12 months. */
  outfitMonths: { month: string; count: number }[]
}

const hasCapitals = (s: string) => Number(s !== s.toLocaleLowerCase())

/** The wardrobe as it is now: computed only from saved records. */
export function computeWardrobe(input: {
  items: readonly ClothingItem[]
  outfits: readonly OutfitWithItems[]
  categories: CategoryIndex
  colourLabel: (name: string) => string
  today: string
}): WardrobeStats {
  const { items, outfits, categories, today } = input

  const sectionCounts = new Map<string, number>()
  const colourCounts = new Map<string, number>()
  const brandGroups = new Map<string, { spellings: Map<string, number>; pieces: number; value: number }>()
  let value = 0
  let priced = 0
  for (const item of items) {
    sectionCounts.set(item.category_id, (sectionCounts.get(item.category_id) ?? 0) + 1)
    if (item.primary_colour) colourCounts.set(item.primary_colour, (colourCounts.get(item.primary_colour) ?? 0) + 1)
    if (item.purchase_price !== null) {
      value += Number(item.purchase_price)
      priced++
    }
    const brand = item.brand?.trim()
    if (brand) {
      const key = brand.toLocaleLowerCase()
      const g = brandGroups.get(key) ?? { spellings: new Map(), pieces: 0, value: 0 }
      g.spellings.set(brand, (g.spellings.get(brand) ?? 0) + 1)
      g.pieces++
      g.value += Number(item.purchase_price ?? 0)
      brandGroups.set(key, g)
    }
  }

  const sections = categories.topLevel
    .filter((c) => sectionCounts.has(c.id))
    .map((c) => ({ key: c.id, label: c.name, count: sectionCounts.get(c.id)! }))

  const colours = [...colourCounts]
    .map(([key, count]) => ({ key, label: input.colourLabel(key), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))

  const brands = [...brandGroups.values()]
    .map((g) => ({
      // Show the spelling used most often; on a tie, one with capitals ("Zara" over "zara").
      brand: [...g.spellings].sort((a, b) => b[1] - a[1] || hasCapitals(b[0]) - hasCapitals(a[0]) || a[0].localeCompare(b[0]))[0]![0],
      pieces: g.pieces,
      value: g.value,
    }))
    .sort((a, b) => b.pieces - a.pieces || b.value - a.value || a.brand.localeCompare(b.brand))
    .slice(0, 8)

  const created = new Map<string, number>()
  for (const o of outfits) created.set(o.created_at.slice(0, 7), (created.get(o.created_at.slice(0, 7)) ?? 0) + 1)
  const yearAgo = `${+today.slice(0, 4) - 1}-${today.slice(5, 7)}`
  const lastYear = monthSpan(`${yearAgo}-01`, today)
    .slice(-12)
    .map((month) => ({ month, count: created.get(month) ?? 0 }))
  // Start at the first month with an outfit, so a new wardrobe isn't a row of empty months.
  const first = lastYear.findIndex((m) => m.count > 0)
  const outfitMonths = first < 0 ? [] : lastYear.slice(first)

  return {
    size: items.length,
    value: Math.round(value * 100) / 100,
    priced,
    unpriced: items.length - priced,
    sections,
    colours,
    noColour: items.filter((i) => !i.primary_colour).length,
    brands,
    noBrand: items.filter((i) => !i.brand?.trim()).length,
    outfits: outfits.length,
    outfitMonths,
  }
}
