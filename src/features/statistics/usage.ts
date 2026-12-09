import type { ClothingItem } from '@/features/clothing/types'
import type { WearRow } from '@/features/calendar/types'
import type { OutfitWithItems } from '@/features/outfits/types'

export type UsageRange = '30d' | '90d' | '365d' | 'all'
export const USAGE_RANGES: readonly { value: UsageRange; label: string; days: number | null }[] = [
  { value: '30d', label: '30 days', days: 30 },
  { value: '90d', label: '3 months', days: 90 },
  { value: '365d', label: '12 months', days: 365 },
  { value: 'all', label: 'All time', days: null },
]

/** First day included in the range (yyyy-MM-dd), or null for all time. */
export function rangeStart(range: UsageRange, today: string): string | null {
  const days = USAGE_RANGES.find((r) => r.value === range)?.days
  if (!days) return null
  const t = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10)) - (days - 1) * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}

export interface ItemCount {
  item: ClothingItem
  count: number
}

export interface Combination {
  itemIds: string[]
  /** Saved outfit with exactly these pieces, if any. */
  outfit?: OutfitWithItems
  /** Days worn together. */
  count: number
}

export interface MonthBucket {
  /** yyyy-MM */
  month: string
  /** Days with at least one wear logged. */
  days: number
  wears: number
}

export interface UsageStats {
  wears: number
  daysLogged: number
  piecesWorn: number
  /** 0–1: share of the wardrobe worn at least once in the range. */
  wardrobeShare: number
  wearsPerWeek: number
  mostWorn: ItemCount[]
  leastWorn: ItemCount[]
  neverWorn: ClothingItem[]
  combinations: Combination[]
  favourites: { outfit: OutfitWithItems; days: number }[]
  months: MonthBucket[]
  /** Wears per wardrobe section (category id), most first. */
  sectionWears: { categoryId: string; wears: number }[]
}

const keyOf = (ids: Iterable<string>) => [...ids].sort().join('+')

/** Every figure comes from wear_history rows; nothing is estimated. */
export function computeUsage(input: {
  items: readonly ClothingItem[]
  outfits: readonly OutfitWithItems[]
  wear: readonly WearRow[]
  range: UsageRange
  today: string
}): UsageStats {
  const { items, outfits, today } = input
  const from = rangeStart(input.range, today)
  const wear = input.wear.filter((w) => (!from || w.worn_on >= from) && w.worn_on <= today)
  const byId = new Map(items.map((i) => [i.id, i]))

  const counts = new Map<string, number>()
  const days = new Map<string, Set<string>>()
  const outfitDays = new Map<string, Set<string>>()
  for (const w of wear) {
    counts.set(w.clothing_item_id, (counts.get(w.clothing_item_id) ?? 0) + 1)
    let d = days.get(w.worn_on)
    if (!d) days.set(w.worn_on, (d = new Set()))
    d.add(w.clothing_item_id)
    if (w.outfit_id) {
      let o = outfitDays.get(w.outfit_id)
      if (!o) outfitDays.set(w.outfit_id, (o = new Set()))
      o.add(w.worn_on)
    }
  }

  const sectionWears = new Map<string, number>()
  for (const w of wear) {
    const section = byId.get(w.clothing_item_id)?.category_id
    if (section) sectionWears.set(section, (sectionWears.get(section) ?? 0) + 1)
  }

  const worn: ItemCount[] = [...counts].flatMap(([id, count]) => (byId.has(id) ? [{ item: byId.get(id)!, count }] : []))
  const averageWears = worn.reduce((t, x) => t + x.count, 0) / Math.max(1, worn.length)
  const mostWorn = [...worn].sort((a, b) => b.count - a.count || a.item.name.localeCompare(b.item.name)).slice(0, 5)
  const leastWorn = [...worn]
    .sort((a, b) => a.count - b.count || (a.item.last_worn_on ?? '').localeCompare(b.item.last_worn_on ?? '') || a.item.name.localeCompare(b.item.name))
    // Only pieces worn less than average, and never one already listed as most worn.
    .filter((x) => x.count < averageWears && !mostWorn.includes(x))
    .slice(0, 5)
  // Only pieces you owned for the whole range can fairly be called "never worn" in it.
  const neverWorn = items
    .filter((i) => !counts.has(i.id) && (!from || i.created_at.slice(0, 10) <= from || input.range === 'all'))
    .sort((a, b) => a.created_at.localeCompare(b.created_at))

  const outfitByKey = new Map(outfits.map((o) => [keyOf(o.outfit_items.map((i) => i.clothing_item_id)), o]))
  const combos = new Map<string, Combination>()
  for (const ids of days.values()) {
    if (ids.size < 2) continue
    const key = keyOf(ids)
    const c = combos.get(key) ?? { itemIds: [...ids].sort(), outfit: outfitByKey.get(key), count: 0 }
    c.count++
    combos.set(key, c)
  }
  const combinations = [...combos.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count).slice(0, 5)

  const favourites = outfits
    .filter((o) => o.is_favourite)
    .map((outfit) => ({ outfit, days: outfitDays.get(outfit.id)?.size ?? 0 }))
    .sort((a, b) => b.days - a.days || a.outfit.name.localeCompare(b.outfit.name))

  const monthMap = new Map<string, MonthBucket>()
  for (const [day, ids] of days) {
    const m = day.slice(0, 7)
    const b = monthMap.get(m) ?? { month: m, days: 0, wears: 0 }
    b.days++
    b.wears += ids.size
    monthMap.set(m, b)
  }
  const months = monthSpan(from ?? [...days.keys()].sort()[0] ?? today, today).map((m) => monthMap.get(m) ?? { month: m, days: 0, wears: 0 })

  const firstDay = from ?? [...days.keys()].sort()[0] ?? today
  const spanDays = Math.max(1, (Date.parse(today) - Date.parse(firstDay)) / 86_400_000 + 1)
  return {
    wears: wear.length,
    daysLogged: days.size,
    piecesWorn: worn.length,
    wardrobeShare: items.length ? worn.length / items.length : 0,
    wearsPerWeek: Math.round((days.size / spanDays) * 7 * 10) / 10,
    mostWorn,
    leastWorn,
    neverWorn,
    combinations,
    favourites,
    months: months.slice(-12),
    sectionWears: [...sectionWears].map(([categoryId, n]) => ({ categoryId, wears: n })).sort((a, b) => b.wears - a.wears || a.categoryId.localeCompare(b.categoryId)),
  }
}

/** yyyy-MM for every month from `from` to `to`, inclusive. */
export function monthSpan(from: string, to: string): string[] {
  const out: string[] = []
  let y = +from.slice(0, 4)
  let m = +from.slice(5, 7)
  const end = to.slice(0, 7)
  for (let guard = 0; guard < 600; guard++) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key >= end) break
    m++
    if (m > 12) {
      m = 1
      y++
    }
  }
  return out
}
