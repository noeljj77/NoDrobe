import { getColour } from '@/services/colour/palette'

/**
 * Colour harmony for outfits. Works on NoDrobe's palette names (free text
 * is normalised onto them when items are saved), using hue angles for colour
 * relationships and a menswear-style notion of neutrals.
 */
export type Harmony = 'neutral' | 'monochrome' | 'accent' | 'analogous' | 'complementary' | 'mixed'

export const HARMONIES: readonly { value: Exclude<Harmony, 'mixed'>; label: string; description: string }[] = [
  { value: 'neutral', label: 'Neutral', description: 'Black, white, grey, beige, navy, brown, olive' },
  { value: 'accent', label: 'One accent', description: 'Neutrals with a single colour' },
  { value: 'monochrome', label: 'Monochrome', description: 'Shades of one colour' },
  { value: 'analogous', label: 'Analogous', description: 'Neighbouring colours' },
  { value: 'complementary', label: 'Complementary', description: 'Opposite colours' },
]

/** Colours that work as a base in most outfits. */
export const NEUTRALS = new Set(['black', 'white', 'grey', 'light-grey', 'charcoal', 'cream', 'beige', 'khaki', 'brown', 'olive', 'navy'])
export const isNeutral = (c: string) => NEUTRALS.has(c)

/** Pairs that usually look unintentional together. */
const CLASHES = new Set(
  [['red', 'pink'], ['orange', 'pink'], ['burgundy', 'orange'], ['purple', 'orange'], ['green', 'red'], ['rust', 'pink'], ['mustard', 'pink'], ['peach', 'red'], ['turquoise', 'red'], ['mustard', 'purple'], ['maroon', 'orange'], ['magenta', 'orange'], ['magenta', 'red'], ['coral', 'magenta']].map(([a, b]) => [a, b].sort().join('|')),
)
/** Neutral pairs that are traditionally avoided or need care. */
const AWKWARD_NEUTRALS = new Map<string, number>([
  ['black|navy', 0.7],
  ['black|brown', 0.75],
  ['black|charcoal', 0.8],
])

const pairKey = (a: string, b: string) => [a, b].sort().join('|')

export function hueOf(colour: string): number | null {
  const hex = getColour(colour)?.hex
  if (!hex) return null
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number]
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const d = max - min
  if (d === 0) return null
  let h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  h *= 60
  return h < 0 ? h + 360 : h
}

export function hueDistance(a: string, b: string): number | null {
  const ha = hueOf(a)
  const hb = hueOf(b)
  if (ha === null || hb === null) return null
  const d = Math.abs(ha - hb)
  return Math.min(d, 360 - d)
}

/** How well two colours go together, 0–1. */
export function pairScore(a: string | null, b: string | null): number {
  if (!a || !b) return 0.7 // unknown colour: neither reward nor punish much
  if (a === b) return isNeutral(a) ? 0.9 : 0.8
  const key = pairKey(a, b)
  if (isNeutral(a) && isNeutral(b)) return AWKWARD_NEUTRALS.get(key) ?? 0.95
  if (isNeutral(a) || isNeutral(b)) return 0.9
  if (CLASHES.has(key)) return 0.2
  const d = hueDistance(a, b) ?? 90
  if (d <= 40) return 0.8 // analogous
  if (d >= 150) return 0.72 // complementary
  return 0.45
}

/** Classify an outfit's colours, for explanations and the colour mode. */
export function classifyHarmony(colours: readonly string[]): Harmony {
  const distinct = [...new Set(colours)]
  const accents = distinct.filter((c) => !isNeutral(c))
  if (distinct.length === 0 || accents.length === 0) {
    // Shades of one neutral family (e.g. navy + blue handled below) still count as neutral.
    return 'neutral'
  }
  if (distinct.length === 1) return 'monochrome'
  if (accents.length === 1) {
    // navy + blue, burgundy + red… one colour in two shades reads as monochrome.
    const others = distinct.filter((c) => c !== accents[0])
    if (others.every((o) => (hueDistance(o, accents[0]!) ?? 999) <= 25 && !['black', 'white', 'grey', 'light-grey', 'charcoal'].includes(o))) return 'monochrome'
    return 'accent'
  }
  if (accents.length === 2) {
    const d = hueDistance(accents[0]!, accents[1]!) ?? 90
    if (d <= 40) return 'analogous'
    if (d >= 150) return 'complementary'
  } else if (accents.every((a) => accents.every((b) => (hueDistance(a, b) ?? 90) <= 45))) return 'analogous'
  return 'mixed'
}

/**
 * Score a set of garment colours (main pieces) plus accessories (weighted
 * lightly), 0–1. More than two accent colours is penalised.
 */
export function colourScore(main: readonly (string | null)[], accessories: readonly (string | null)[] = []): number {
  const pairs: { s: number; w: number }[] = []
  for (let i = 0; i < main.length; i++) for (let j = i + 1; j < main.length; j++) pairs.push({ s: pairScore(main[i]!, main[j]!), w: 1 })
  for (const a of accessories) for (const m of main) pairs.push({ s: pairScore(a, m), w: 0.35 })
  if (pairs.length === 0) return 0.75
  const totalW = pairs.reduce((t, p) => t + p.w, 0)
  let score = pairs.reduce((t, p) => t + p.s * p.w, 0) / totalW
  // The weakest pair matters: one clash spoils the look.
  const worst = Math.min(...pairs.filter((p) => p.w === 1).map((p) => p.s), 1)
  score = 0.7 * score + 0.3 * worst
  const accents = new Set(main.filter((c): c is string => !!c && !isNeutral(c)))
  if (accents.size > 2) score *= 0.75
  return Math.max(0, Math.min(1, score))
}

export function describeHarmony(h: Harmony): string {
  switch (h) {
    case 'neutral':
      return 'the neutral palette is easy and works together'
    case 'monochrome':
      return 'shades of one colour give a clean, tonal look'
    case 'accent':
      return 'neutrals let a single colour stand out'
    case 'analogous':
      return 'neighbouring colours blend naturally'
    case 'complementary':
      return 'opposite colours create a confident contrast'
    case 'mixed':
      return 'the colours are varied, so keep the rest simple'
  }
}
