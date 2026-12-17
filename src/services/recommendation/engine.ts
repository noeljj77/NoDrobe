import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import { labelFor, OCCASIONS, STYLES } from '@/features/clothing/options'
import { roleForItem } from '@/features/outfits/roles'
import type { OutfitRole } from '@/features/outfits/types'
import { getColour } from '@/services/colour/palette'
import { classifyHarmony, colourScore, describeHarmony, hueDistance, isNeutral, pairScore, type Harmony } from './colour'
import { createRng, pickWeighted, type Rng } from './random'
import { categoryScore, eligible, fitsWith, occasionFit, styleFit, varietyFit, weatherFit, warmthOf, type Candidate } from './rules'
import type { WeatherCondition } from './weather'

/**
 * Deterministic outfit recommendation engine. Pure functions only: give it
 * the wardrobe, preferences, history and a seed, and it returns the same
 * outfit every time. No network, no AI service.
 */
export type { Candidate } from './rules'

export type DiscoverMode = 'random' | 'occasion' | 'colour' | 'style' | 'weather'
export type TargetHarmony = Exclude<Harmony, 'mixed'>

export interface Preferences {
  occasion?: string | null
  style?: string | null
  weather?: WeatherCondition | null
  harmony?: TargetHarmony | null
  /** Build around this colour. */
  colour?: string | null
  /** Add accessories (default true). */
  accessories?: boolean
  /** Return what's possible when a slot can't be filled. */
  allowPartial?: boolean
  /** Ignore what was worn or suggested recently. */
  ignoreHistory?: boolean
}

export interface Weights {
  occasion: number
  colour: number
  style: number
  category: number
  variety: number
  weather: number
}

/** Occasion 25 · colour 25 · style 20 · category 15 · variety 15 (weather joins when chosen). */
export const DEFAULT_WEIGHTS: Weights = { occasion: 0.25, colour: 0.25, style: 0.2, category: 0.15, variety: 0.15, weather: 0.2 }

export interface History {
  /** Combination keys suggested recently. */
  generated: ReadonlySet<string>
  /** Combination keys of outfits worn recently. */
  worn: ReadonlySet<string>
  /** Saved outfits by combination key → name. */
  saved: ReadonlyMap<string, string>
}

export const EMPTY_HISTORY: History = { generated: new Set(), worn: new Set(), saved: new Map() }

export interface EngineInput {
  candidates: readonly Candidate[]
  prefs: Preferences
  history?: History
  /** YYYY-MM-DD */
  today: string
  seed: number
  weights?: Partial<Weights>
  /** Keys already shown in this session (regenerate never repeats them while alternatives exist). */
  exclude?: ReadonlySet<string>
}

export interface Recommendation {
  key: string
  pieces: Candidate[]
  /** 0–100 */
  score: number
  breakdown: Partial<Record<keyof Weights, number>>
  harmony: Harmony
  /** "White tee + Beige chinos + White sneakers" */
  title: string
  /** "Suggested because …" */
  summary: string
  reasons: string[]
  notes: string[]
  partial: boolean
  missing: OutfitRole[]
  /** Name of an existing saved outfit with exactly these pieces. */
  savedAs?: string
}

export type RecommendResult = { ok: true; recommendation: Recommendation } | { ok: false; message: string; missing: OutfitRole[] }

export const MAIN_ROLES: readonly OutfitRole[] = ['outerwear', 'top', 'full_body', 'bottom', 'footwear']
const ORDER: OutfitRole[] = ['outerwear', 'top', 'full_body', 'bottom', 'footwear', 'accessory', 'other']

export function comboKey(ids: Iterable<string>): string {
  return [...ids].sort().join('+')
}

export function toCandidates(items: readonly ClothingItem[], categories: CategoryIndex): Candidate[] {
  return items.map((item) => {
    const section = categories.byId.get(item.category_id)?.slug ?? ''
    const type = (item.subcategory_id && categories.byId.get(item.subcategory_id)?.slug) || section
    return { item, role: roleForItem(item, categories), type, section }
  })
}

const coloursOf = (c: Candidate) => [c.item.primary_colour, c.item.secondary_colour].filter((x): x is string => !!x)
const isMain = (c: Candidate) => c.role !== 'accessory' && c.role !== 'other'
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 1)
/** Main garments count fully, accessories lightly. */
function weightedMean(pieces: readonly Candidate[], f: (c: Candidate) => number): number {
  let sum = 0
  let w = 0
  for (const p of pieces) {
    const pw = isMain(p) ? 1 : 0.4
    sum += f(p) * pw
    w += pw
  }
  return w ? sum / w : 1
}

/* ------------------------------------------------------------------ */
/* Scoring                                                             */
/* ------------------------------------------------------------------ */

interface Scored {
  pieces: Candidate[]
  key: string
  total: number
  breakdown: Partial<Record<keyof Weights, number>>
  harmony: Harmony
}

export function scoreOutfit(pieces: readonly Candidate[], input: Pick<EngineInput, 'prefs' | 'history' | 'today' | 'weights'>): Scored | null {
  const category = categoryScore(pieces)
  if (category === null) return null
  const { prefs } = input
  const weights = { ...DEFAULT_WEIGHTS, ...input.weights }
  const history = input.history ?? EMPTY_HISTORY
  const main = pieces.filter(isMain)
  const accessories = pieces.filter((p) => !isMain(p))
  const harmony = classifyHarmony(main.map((p) => p.item.primary_colour).filter((c): c is string => !!c))

  let colour = colourScore(main.map((p) => p.item.primary_colour), accessories.map((p) => p.item.primary_colour))
  if (prefs.harmony) colour = harmony === prefs.harmony ? Math.min(1, colour + 0.1) : colour * 0.35
  if (prefs.colour && !main.some((p) => coloursOf(p).includes(prefs.colour!))) colour *= 0.3

  const breakdown: Scored['breakdown'] = { category, colour }
  if (prefs.occasion) breakdown.occasion = weightedMean(pieces, (c) => occasionFit(c, prefs.occasion!))
  breakdown.style = prefs.style ? weightedMean(pieces, (c) => styleFit(c, prefs.style!)) : styleCoherence(pieces)
  if (prefs.weather) {
    let w = weightedMean(pieces, (c) => weatherFit(c, prefs.weather!))
    if (prefs.weather === 'cold' && !pieces.some((p) => p.role === 'outerwear') && !main.some((p) => warmthOf(p) >= 4)) w *= 0.7
    breakdown.weather = w
  }
  const key = comboKey(pieces.map((p) => p.item.id))
  if (!prefs.ignoreHistory) {
    let v = mean(pieces.map((p) => varietyFit(p, input.today)))
    if (history.generated.has(key)) v *= 0.5
    if (history.worn.has(key)) v *= 0.6
    if (history.saved.has(key)) v *= 0.8
    breakdown.variety = v
  }

  let num = 0
  let den = 0
  for (const [k, s] of Object.entries(breakdown) as [keyof Weights, number][]) {
    num += weights[k] * s
    den += weights[k]
  }
  return { pieces: [...pieces], key, total: den ? num / den : 0, breakdown, harmony }
}

/** Without a chosen style: do the pieces share a style? */
function styleCoherence(pieces: readonly Candidate[]): number {
  const tagged = pieces.filter((p) => p.item.style_tags.length > 0)
  if (tagged.length < 2) return 0.85
  const counts = new Map<string, number>()
  for (const p of tagged) for (const t of p.item.style_tags) counts.set(t, (counts.get(t) ?? 0) + 1)
  const best = Math.max(...counts.values())
  return 0.6 + 0.4 * (best / tagged.length)
}

/* ------------------------------------------------------------------ */
/* Sampling                                                            */
/* ------------------------------------------------------------------ */

type Pools = Map<OutfitRole, Candidate[]>

function itemFit(c: Candidate, prefs: Preferences, today: string): number {
  let f = 1
  if (prefs.occasion) f *= occasionFit(c, prefs.occasion)
  if (prefs.style) f *= styleFit(c, prefs.style)
  if (prefs.weather) f *= weatherFit(c, prefs.weather)
  if (!prefs.ignoreHistory) f *= 0.4 + 0.6 * varietyFit(c, today)
  return f
}

function harmonyWeight(c: Candidate, chosen: readonly string[], harmony: TargetHarmony): number {
  const colour = c.item.primary_colour
  if (!colour) return 0.5
  const accents = chosen.filter((x) => !isNeutral(x))
  switch (harmony) {
    case 'neutral':
      return isNeutral(colour) ? 1 : 0.08
    case 'accent':
      return isNeutral(colour) ? 1 : accents.length ? 0.08 : 1.2
    case 'monochrome': {
      if (chosen.length === 0) return isNeutral(colour) ? 0.6 : 1.4
      const base = chosen[0]!
      if (colour === base || (hueDistance(colour, base) ?? 999) <= 25) return 1.5
      return isNeutral(colour) ? 0.3 : 0.05
    }
    case 'analogous':
      if (isNeutral(colour)) return 0.6
      return accents.length === 0 || accents.every((a) => (hueDistance(a, colour) ?? 999) <= 45) ? 1.3 : 0.1
    case 'complementary':
      if (isNeutral(colour)) return 0.6
      if (accents.length === 0) return 1.2
      return accents.some((a) => (hueDistance(a, colour) ?? 0) >= 150) ? 1.5 : 0.1
  }
}

function slotWeight(c: Candidate, chosen: readonly Candidate[], input: EngineInput): number {
  let w = itemFit(c, input.prefs, input.today) ** 2
  const colours = chosen.filter(isMain).map((p) => p.item.primary_colour).filter((x): x is string => !!x)
  if (c.item.primary_colour) for (const col of colours) w *= pairScore(c.item.primary_colour, col)
  if (input.prefs.harmony && isMain(c)) w *= harmonyWeight(c, colours, input.prefs.harmony)
  return w
}

function buildPools(input: EngineInput): Pools {
  const pools: Pools = new Map()
  for (const c of input.candidates) {
    if (c.item.laundry_status === 'in_laundry') continue
    if (!eligible(c, input.prefs.occasion)) continue
    const list = pools.get(c.role) ?? []
    list.push(c)
    pools.set(c.role, list)
  }
  return pools
}

function wantsFullBody(pools: Pools, prefs: Preferences, rng: Rng): boolean {
  if (!pools.get('full_body')?.length) return false
  const hasSeparates = !!pools.get('top')?.length && !!pools.get('bottom')?.length
  if (!hasSeparates) return true
  const traditional = prefs.occasion === 'traditional' || prefs.style === 'traditional'
  return rng() < (traditional ? 0.6 : 0.12)
}

function outerwearChance(prefs: Preferences): number {
  switch (prefs.weather) {
    case 'cold': return 1
    case 'rainy': return 0.8
    case 'mild': return 0.4
    case 'hot': return 0
    case 'warm': return 0.05
    default:
      return prefs.occasion === 'formal' || prefs.style === 'formal' ? 0.6 : 0.25
  }
}

const ownsShoes = (input: Pick<EngineInput, 'candidates'>) => input.candidates.some((c) => c.role === 'footwear')

function sampleOutfit(input: EngineInput, pools: Pools, rng: Rng): { pieces: Candidate[]; missing: OutfitRole[] } {
  const { prefs } = input
  // Someone who hasn't added any shoes yet still gets outfits, just without them.
  const shoes: OutfitRole[] = ownsShoes(input) ? ['footwear'] : []
  const core: OutfitRole[] = wantsFullBody(pools, prefs, rng) ? ['full_body', ...shoes] : ['top', 'bottom', ...shoes]
  const missing = core.filter((r) => !pools.get(r)?.length)
  const pieces: Candidate[] = []

  // Anchor on the requested colour first.
  let slots = core.filter((r) => !missing.includes(r))
  if (prefs.colour) {
    const anchorSlots = slots.filter((r) => pools.get(r)!.some((c) => coloursOf(c).includes(prefs.colour!)))
    const anchorRole = anchorSlots[Math.floor(rng() * anchorSlots.length)]
    if (anchorRole) {
      const anchor = pickWeighted(rng, pools.get(anchorRole)!.filter((c) => coloursOf(c).includes(prefs.colour!)), (c) => slotWeight(c, [], input))
      if (anchor) pieces.push(anchor)
      slots = slots.filter((r) => r !== anchorRole)
    }
  }
  for (const role of slots) {
    const options = pools.get(role)!.filter((c) => fitsWith(c, pieces))
    const pick = pickWeighted(rng, options, (c) => slotWeight(c, pieces, input))
    if (pick) pieces.push(pick)
    else missing.push(role)
  }

  if (pools.get('outerwear')?.length && rng() < outerwearChance(prefs)) {
    const options = pools.get('outerwear')!.filter((c) => fitsWith(c, pieces))
    const pick = pickWeighted(rng, options, (c) => slotWeight(c, pieces, input))
    if (pick) pieces.push(pick)
  }

  if (prefs.accessories !== false) pieces.push(...sampleAccessories(input, pools, pieces, rng))
  return { pieces: sortPieces(pieces), missing }
}

function sampleAccessories(input: EngineInput, pools: Pools, pieces: readonly Candidate[], rng: Rng): Candidate[] {
  const pool = pools.get('accessory') ?? []
  if (pool.length === 0) return []
  const want = rng() < 0.45 ? 1 : 2
  const picked: Candidate[] = []
  for (let i = 0; i < want; i++) {
    const options = pool.filter((c) => !picked.some((p) => p.type === c.type) && fitsWith(c, [...pieces, ...picked]))
    const pick = pickWeighted(rng, options, (c) => slotWeight(c, pieces, input))
    if (!pick) break
    picked.push(pick)
  }
  return picked
}

const sortPieces = (pieces: Candidate[]) => [...pieces].sort((a, b) => ORDER.indexOf(a.role) - ORDER.indexOf(b.role))

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

const ROLE_WORDS: Partial<Record<OutfitRole, string>> = { top: 'tops', bottom: 'bottoms', footwear: 'footwear', full_body: 'full outfit pieces' }

/** Why no complete outfit can be made, in plain words. */
export function explainShortfall(input: EngineInput, missing: readonly OutfitRole[]): string {
  const role = missing[0] ?? 'footwear'
  const word = ROLE_WORDS[role] ?? 'pieces'
  const owned = input.candidates.filter((c) => c.role === role)
  if (owned.length === 0) return `Add some ${word} to your wardrobe to get complete outfits.`
  if (owned.every((c) => c.item.laundry_status === 'in_laundry')) return `All your ${word} ${word === 'footwear' ? 'is' : 'are'} in the laundry.`
  if (input.prefs.occasion) return `None of your ${word} suit ${labelFor(OCCASIONS, input.prefs.occasion).toLowerCase()}.`
  return `None of your ${word} work with the rest of this outfit.`
}

const ATTEMPTS = 70

export function recommend(input: EngineInput): RecommendResult {
  const pools = buildPools(input)
  const rng = createRng(input.seed)

  if (input.prefs.colour && !input.candidates.some((c) => isMain(c) && c.item.laundry_status !== 'in_laundry' && coloursOf(c).includes(input.prefs.colour!))) {
    const label = getColour(input.prefs.colour)?.label.toLowerCase() ?? input.prefs.colour
    return { ok: false, message: `Nothing clean in your wardrobe is ${label}.`, missing: [] }
  }

  const seen = new Map<string, Scored & { missing: OutfitRole[] }>()
  let lastMissing: OutfitRole[] = []
  for (let i = 0; i < ATTEMPTS; i++) {
    const { pieces, missing } = sampleOutfit(input, pools, rng)
    if (missing.length && !input.prefs.allowPartial) {
      lastMissing = missing
      continue
    }
    if (pieces.filter(isMain).length < (missing.length ? 1 : 2)) {
      lastMissing = missing
      continue
    }
    const scored = scoreOutfit(pieces, input)
    if (scored && !seen.has(scored.key)) seen.set(scored.key, { ...scored, missing })
  }

  if (seen.size === 0) {
    const missing = lastMissing.length ? lastMissing : (['top', 'bottom', ...(ownsShoes(input) ? ['footwear' as const] : [])] as OutfitRole[]).filter((r) => !pools.get(r)?.length)
    return { ok: false, message: missing.length ? explainShortfall(input, missing) : 'No combination of your clothes works for these choices. Try fewer filters.', missing }
  }

  const ranked = [...seen.values()].sort((a, b) => b.total - a.total || a.key.localeCompare(b.key))
  const fresh = ranked.filter((r) => !input.exclude?.has(r.key))
  const best = (fresh.length ? fresh : ranked)[0]!
  return { ok: true, recommendation: explain(best, input, best.missing) }
}

export type ReplaceTarget = 'outerwear' | 'top' | 'full_body' | 'bottom' | 'footwear' | 'accessories'

/**
 * Swap one part of a recommendation, keeping everything else. `skip` holds
 * item ids already shown for this slot, so repeated taps keep finding new ones.
 */
export function replacePiece(rec: Recommendation, target: ReplaceTarget, input: EngineInput, skip: ReadonlySet<string> = new Set()): RecommendResult {
  const pools = buildPools(input)
  const rng = createRng(input.seed)
  const keep = rec.pieces.filter((p) => (target === 'accessories' ? isMain(p) : p.role !== target))

  const options: Scored[] = []
  if (target === 'accessories') {
    const current = comboKey(rec.pieces.filter((p) => !isMain(p)).map((p) => p.item.id))
    const tried = new Set<string>()
    for (let i = 0; i < 30; i++) {
      const acc = sampleAccessories(input, pools, keep, rng)
      const k = comboKey(acc.map((a) => a.item.id))
      if (k === current || tried.has(k) || acc.some((a) => skip.has(a.item.id))) continue
      tried.add(k)
      const s = scoreOutfit(sortPieces([...keep, ...acc]), input)
      if (s) options.push(s)
    }
  } else {
    const current = rec.pieces.find((p) => p.role === target)?.item.id
    for (const c of pools.get(target) ?? []) {
      if (c.item.id === current || skip.has(c.item.id) || !fitsWith(c, keep)) continue
      const s = scoreOutfit(sortPieces([...keep, c]), input)
      if (s) options.push(s)
    }
  }

  if (options.length === 0) {
    const word = target === 'accessories' ? 'accessories' : (ROLE_WORDS[target] ?? target)
    return { ok: false, message: `No other ${word} go with this outfit.`, missing: [] }
  }
  options.sort((a, b) => b.total - a.total || a.key.localeCompare(b.key))
  const top = options.slice(0, 3)
  const pick = pickWeighted(rng, top, (o) => o.total ** 4)!
  return { ok: true, recommendation: explain(pick, input, rec.missing.filter((m) => m !== target)) }
}

/**
 * Score and explain a fixed set of pieces (a remembered suggestion, today's
 * outfit). Null if the combination is impossible.
 */
export function evaluate(pieces: readonly Candidate[], input: EngineInput): Recommendation | null {
  const s = scoreOutfit(sortPieces([...pieces]), input)
  return s ? explain(s, input, []) : null
}

/* ------------------------------------------------------------------ */
/* Explanations                                                        */
/* ------------------------------------------------------------------ */

const OCCASION_PHRASES: Record<string, string> = {
  college: 'a college day', casual: 'a casual day', 'smart-casual': 'smart casual plans', formal: 'a formal occasion',
  party: 'a party', date: 'a date', travel: 'travelling', gym: 'the gym', traditional: 'a traditional occasion', 'special-event': 'a special event',
}
const WEATHER_PHRASES: Record<WeatherCondition, string> = {
  hot: 'Light, breathable pieces for hot weather.',
  warm: 'Comfortable for warm weather.',
  mild: 'Easy layers for mild weather.',
  cold: 'Warm layers for the cold.',
  rainy: 'Practical pieces for a rainy day.',
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** 'A', 'A and B', 'A, B and C' */
export function listOf(names: readonly string[]): string {
  if (names.length <= 1) return names[0] ?? ''
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

function explain(s: Scored, input: EngineInput, missing: OutfitRole[]): Recommendation {
  const { prefs } = input
  const main = s.pieces.filter(isMain)
  const extras = s.pieces.filter((p) => !isMain(p))
  const title = main.map((p) => p.item.name).join(' + ') + (extras.length ? `, with ${listOf(extras.map((p) => p.item.name))}` : '')

  const reasons: string[] = [`${cap(describeHarmony(s.harmony))}.`]
  if (prefs.occasion && (s.breakdown.occasion ?? 0) >= 0.7) reasons.push(`Suits ${OCCASION_PHRASES[prefs.occasion] ?? labelFor(OCCASIONS, prefs.occasion).toLowerCase()}.`)
  if (prefs.style && (s.breakdown.style ?? 0) >= 0.7) reasons.push(`Has a ${labelFor(STYLES, prefs.style).toLowerCase()} feel.`)
  if (prefs.weather && (s.breakdown.weather ?? 0) >= 0.7) reasons.push(WEATHER_PHRASES[prefs.weather])
  if ((s.breakdown.category ?? 0) >= 0.85) reasons.push('The pieces are equally dressy, so nothing looks out of place.')
  if (!prefs.ignoreHistory) {
    const restful = main.every((p) => !p.item.last_worn_on || Date.parse(input.today) - Date.parse(p.item.last_worn_on) > 7 * 86_400_000)
    if (restful) reasons.push('None of these were worn in the last week.')
  }

  const notes: string[] = []
  const savedAs = input.history?.saved.get(s.key)
  if (savedAs) notes.push(`You already saved this as “${savedAs}”.`)
  if (prefs.occasion && (s.breakdown.occasion ?? 1) < 0.6)
    notes.push(`You have few pieces for ${OCCASION_PHRASES[prefs.occasion] ?? 'this occasion'}, so this is the closest match.`)
  if (prefs.style && (s.breakdown.style ?? 1) < 0.6) notes.push(`You have few ${labelFor(STYLES, prefs.style).toLowerCase()} pieces, so this is the closest match.`)
  if (prefs.weather && (s.breakdown.weather ?? 1) < 0.6) notes.push(`Few of your clothes suit ${prefs.weather} weather, so this is the closest match.`)
  // Shoes and accessories aren't washed after one wear.
  const unwashed = s.pieces.filter((p) => p.item.laundry_status === 'worn' && p.role !== 'footwear' && isMain(p))
  if (unwashed.length) notes.push(`${listOf(unwashed.map((p) => p.item.name))} ${unwashed.length > 1 ? 'have' : 'has'} been worn since the last wash.`)
  if (missing.length) notes.push(`Partial outfit: no ${missing.map((m) => ROLE_WORDS[m] ?? m).join(' or ')} available.`)
  if (!ownsShoes(input)) notes.push('Add shoes to your wardrobe and they’ll be part of your outfits too.')

  let why = describeHarmony(s.harmony)
  if (prefs.occasion && (s.breakdown.occasion ?? 0) >= 0.7) why += ` and it suits ${OCCASION_PHRASES[prefs.occasion] ?? 'the occasion'}`
  else if (prefs.weather && (s.breakdown.weather ?? 0) >= 0.7) why += ` and it's right for ${prefs.weather} weather`
  else if (prefs.style && (s.breakdown.style ?? 0) >= 0.7) why += ` and it has a ${labelFor(STYLES, prefs.style).toLowerCase()} feel`

  return {
    key: s.key,
    pieces: s.pieces,
    score: Math.round(s.total * 100),
    breakdown: s.breakdown,
    harmony: s.harmony,
    title,
    summary: `Suggested because ${why}.`,
    reasons,
    notes,
    partial: missing.length > 0,
    missing,
    savedAs,
  }
}
