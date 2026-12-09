import type { ClothingItem } from '@/features/clothing/types'
import type { OutfitRole } from '@/features/outfits/types'
import type { WeatherCondition } from './weather'

/**
 * Wardrobe knowledge the engine reasons with. Types are the built-in type
 * slugs (custom types fall back to their section). Everything is a plain
 * table so it is easy to read, test and tune.
 */
export interface Candidate {
  item: ClothingItem
  role: OutfitRole
  /** Type slug (e.g. "chinos"), or the section slug for items without a type. */
  type: string
  /** Section slug (e.g. "bottoms"). */
  section: string
}

/** 1 athletic · 2 casual · 3 smart casual · 4 business · 5 formal */
const TYPE_FORMALITY: Record<string, number> = {
  't-shirts': 2, 'oversized-t-shirts': 1.8, shirts: 3.5, 'polo-shirts': 3, sweatshirts: 2, hoodies: 1.8, sweaters: 3,
  jeans: 2.3, trousers: 3.5, chinos: 3, shorts: 1.5, joggers: 1.5, 'track-pants': 1, 'formal-trousers': 4.5,
  sneakers: 2.2, 'running-shoes': 1, 'formal-shoes': 4.5, boots: 3, sandals: 1.5, slippers: 1,
  jackets: 2.5, blazers: 4, coats: 4, rainwear: 2,
  kurtas: 3, 'traditional-shirts': 3, 'dhoti-mundu': 3, 'ethnic-trousers': 3, 'traditional-footwear': 3, 'other-traditional': 3.5,
}
const SECTION_FORMALITY: Record<string, number> = { tops: 2.5, bottoms: 2.5, footwear: 2.5, outerwear: 3, traditional: 3 }

export const formalityOf = (c: Pick<Candidate, 'type' | 'section'>) => TYPE_FORMALITY[c.type] ?? SECTION_FORMALITY[c.section] ?? 2.5

/** Pieces that are never worn together. */
const HARD_CLASHES = new Set(
  [
    ['formal-shoes', 'shorts'], ['formal-shoes', 'track-pants'], ['formal-shoes', 'joggers'],
    ['blazers', 'track-pants'], ['blazers', 'shorts'], ['blazers', 'slippers'], ['coats', 'shorts'], ['coats', 'slippers'],
    ['formal-trousers', 'running-shoes'], ['formal-trousers', 'slippers'], ['formal-trousers', 'hoodies'],
    ['dhoti-mundu', 'running-shoes'],
  ].map(([a, b]) => [a, b].sort().join('|')),
)

/** Bottoms without belt loops. */
const NO_BELT = new Set(['joggers', 'track-pants', 'dhoti-mundu'])

export const SPORT_TYPES = new Set(['t-shirts', 'oversized-t-shirts', 'sweatshirts', 'hoodies', 'shorts', 'joggers', 'track-pants', 'running-shoes', 'sneakers', 'caps', 'watches'])

/** Types that are simply wrong for an occasion; they are left out entirely. */
const OCCASION_EXCLUDES: Record<string, Set<string>> = {
  formal: new Set(['shorts', 'track-pants', 'joggers', 'slippers', 'running-shoes', 'sandals', 'hoodies', 'sweatshirts', 'caps', 'oversized-t-shirts', 'rainwear']),
  gym: new Set(['formal-shoes', 'formal-trousers', 'blazers', 'coats', 'shirts', 'jeans', 'trousers', 'chinos', 'boots', 'jewellery', 'kurtas', 'dhoti-mundu', 'ethnic-trousers', 'traditional-shirts', 'other-traditional', 'traditional-footwear', 'slippers', 'sandals']),
  'special-event': new Set(['track-pants', 'joggers', 'slippers', 'running-shoes', 'caps']),
}

export const OCCASION_FORMALITY: Record<string, [number, number]> = {
  gym: [1, 1.5], casual: [1.5, 3], college: [1.5, 3], travel: [1.5, 3], 'smart-casual': [2.2, 4], date: [2.2, 4],
  party: [2, 4], formal: [4, 5], 'special-event': [3, 5], traditional: [2.5, 4],
}
export const STYLE_FORMALITY: Record<string, [number, number]> = {
  sporty: [1, 2.2], streetwear: [1.5, 2.5], casual: [1.5, 3], minimalist: [2, 4], 'smart-casual': [2.2, 4],
  'business-casual': [3, 4.5], 'old-money': [3, 5], formal: [4, 5], traditional: [2.5, 4],
}

const STYLE_TYPES: Record<string, Set<string>> = {
  streetwear: new Set(['hoodies', 'oversized-t-shirts', 'sweatshirts', 'sneakers', 'caps', 'joggers', 'jeans', 'jackets']),
  'old-money': new Set(['polo-shirts', 'sweaters', 'shirts', 'chinos', 'trousers', 'blazers', 'formal-shoes', 'watches', 'belts', 'coats']),
  sporty: SPORT_TYPES,
}

export function rangeFit(value: number, [lo, hi]: [number, number]): number {
  if (value >= lo && value <= hi) return 1
  const d = value < lo ? lo - value : value - hi
  return Math.max(0.05, 1 - d * 0.45)
}

const isAccessory = (c: Candidate) => c.role === 'accessory'

/** False if the piece should never be suggested for this occasion. */
export function eligible(c: Candidate, occasion: string | null | undefined): boolean {
  if (!occasion) return true
  if (c.item.occasions.includes(occasion)) return true
  return !OCCASION_EXCLUDES[occasion]?.has(c.type)
}

/** Tags the user set win over type defaults. */
function withTags(fit: number, tags: readonly string[], wanted: string): number {
  if (tags.length === 0) return fit
  return tags.includes(wanted) ? Math.max(fit, 0.95) : fit * 0.7
}

export function occasionFit(c: Candidate, occasion: string): number {
  let fit: number
  if (isAccessory(c)) {
    fit = c.type === 'caps' && (OCCASION_FORMALITY[occasion]?.[0] ?? 0) >= 3 ? 0.1 : 0.85
  } else if (occasion === 'traditional') {
    fit = c.section === 'traditional' ? 1 : c.role === 'footwear' ? 0.6 : 0.4
  } else if (occasion === 'gym') {
    fit = SPORT_TYPES.has(c.type) ? 1 : 0.3
  } else {
    fit = rangeFit(formalityOf(c), OCCASION_FORMALITY[occasion] ?? [1, 5])
  }
  return withTags(fit, c.item.occasions, occasion)
}

export function styleFit(c: Candidate, style: string): number {
  let fit: number
  if (style === 'traditional') fit = c.section === 'traditional' ? 1 : isAccessory(c) ? 0.85 : c.role === 'footwear' ? 0.6 : 0.4
  else {
    fit = isAccessory(c) ? 0.85 : rangeFit(formalityOf(c), STYLE_FORMALITY[style] ?? [1, 5])
    if (STYLE_TYPES[style]?.has(c.type)) fit = Math.max(fit, 1)
    if (style === 'minimalist') {
      if (c.item.pattern && ['graphic', 'printed', 'floral', 'colour-block'].includes(c.item.pattern)) fit *= 0.45
      else if (!c.item.pattern || c.item.pattern === 'solid') fit = Math.max(fit, 0.9)
    }
  }
  return withTags(fit, c.item.style_tags, style)
}

/** 0 very light … 5 very warm. */
const TYPE_WARMTH: Record<string, number> = {
  't-shirts': 1, 'oversized-t-shirts': 1, shirts: 2, 'polo-shirts': 1, sweatshirts: 3, hoodies: 3, sweaters: 4,
  jeans: 3, trousers: 2, chinos: 2, shorts: 0, joggers: 2, 'track-pants': 2, 'formal-trousers': 2,
  sneakers: 2, 'running-shoes': 1, 'formal-shoes': 2, boots: 4, sandals: 0, slippers: 0,
  jackets: 3, blazers: 3, coats: 5, rainwear: 2,
  kurtas: 1, 'traditional-shirts': 1, 'dhoti-mundu': 0, 'ethnic-trousers': 1, 'traditional-footwear': 0,
}
const MATERIAL_WARMTH: [RegExp, number][] = [
  [/linen|khadi|mesh/i, -1],
  [/wool|fleece|cashmere|down|sherpa/i, 2],
  [/corduroy|leather|suede|tweed|flannel/i, 1],
]

export function warmthOf(c: Candidate): number {
  let w = TYPE_WARMTH[c.type] ?? 2
  for (const [re, delta] of MATERIAL_WARMTH) if (c.item.material && re.test(c.item.material)) w += delta
  return Math.max(0, Math.min(5, w))
}

const WEATHER_SEASONS: Record<WeatherCondition, string[]> = {
  hot: ['summer'], warm: ['summer', 'spring'], mild: ['spring', 'autumn'], cold: ['winter'], rainy: ['monsoon'],
}

export function weatherFit(c: Candidate, weather: WeatherCondition): number {
  let fit: number
  if (isAccessory(c)) {
    fit = c.type === 'sunglasses' ? (weather === 'hot' || weather === 'warm' ? 1 : weather === 'rainy' ? 0.2 : 0.7) : 1
  } else {
    const w = warmthOf(c)
    switch (weather) {
      case 'hot': fit = w <= 1 ? 1 : w === 2 ? 0.65 : w === 3 ? 0.3 : 0.1; break
      case 'warm': fit = w <= 2 ? 1 : w === 3 ? 0.6 : 0.25; break
      case 'mild': fit = w >= 1 && w <= 3 ? 1 : w === 0 ? 0.7 : w === 4 ? 0.75 : 0.45; break
      case 'cold': fit = w >= 3 ? 1 : w === 2 ? 0.7 : w === 1 ? 0.45 : 0.15; break
      case 'rainy':
        fit = c.type === 'rainwear' || c.type === 'boots' ? 1 : /suede|linen/i.test(c.item.material ?? '') ? 0.3 : w >= 1 && w <= 3 ? 0.85 : 0.6
        if (c.role === 'footwear' && c.item.primary_colour === 'white') fit *= 0.7
        break
    }
  }
  const seasons = c.item.seasons
  if (seasons.length > 0 && !seasons.includes('all-year')) {
    fit = seasons.some((s) => WEATHER_SEASONS[weather].includes(s)) ? Math.max(fit, 0.9) : fit * 0.6
  }
  return fit
}

/** Less weight for things worn very recently or not washed since. */
export function varietyFit(c: Candidate, today: string): number {
  let fit = 1
  if (c.item.last_worn_on) {
    const days = Math.round((Date.parse(today) - Date.parse(c.item.last_worn_on)) / 86_400_000)
    fit = days <= 1 ? 0.2 : days <= 3 ? 0.45 : days <= 7 ? 0.7 : days <= 14 ? 0.85 : 1
  }
  if (c.item.laundry_status === 'worn' && c.role !== 'accessory' && c.role !== 'footwear') fit *= 0.7
  return fit
}

/**
 * How well the main garments go together structurally (0–1), or null if the
 * combination is impossible: a hard clash, or formality too far apart.
 */
export function categoryScore(pieces: readonly Candidate[]): number | null {
  const main = pieces.filter((p) => p.role !== 'accessory' && p.role !== 'other')
  const types = pieces.map((p) => p.type)
  for (let i = 0; i < types.length; i++)
    for (let j = i + 1; j < types.length; j++) if (HARD_CLASHES.has([types[i], types[j]].sort().join('|'))) return null
  const bottom = pieces.find((p) => p.role === 'bottom')
  if (pieces.some((p) => p.type === 'belts') && (!bottom || NO_BELT.has(bottom.type))) return null

  let score = 1
  if (main.length > 1) {
    const f = main.map(formalityOf)
    const spread = Math.max(...f) - Math.min(...f)
    if (spread > 2.5) return null
    score = spread <= 1 ? 1 : spread <= 1.5 ? 0.85 : spread <= 2 ? 0.65 : 0.4
  }
  // Leather rule: a belt matches the shoes.
  const belt = pieces.find((p) => p.type === 'belts')?.item.primary_colour
  const shoes = pieces.find((p) => p.role === 'footwear')
  const leather = ['black', 'brown']
  if (belt && shoes && ['formal-shoes', 'boots'].includes(shoes.type) && leather.includes(belt) && leather.includes(shoes.item.primary_colour ?? '') && belt !== shoes.item.primary_colour) score *= 0.8
  return score
}

/** May this piece join the outfit at all (belts need belt loops, etc.)? */
export function fitsWith(c: Candidate, pieces: readonly Candidate[]): boolean {
  if (c.type === 'belts') {
    const bottom = pieces.find((p) => p.role === 'bottom')
    return !!bottom && !NO_BELT.has(bottom.type)
  }
  return categoryScore([...pieces, c]) !== null
}
