/**
 * NoDrobe colour vocabulary. Every stored colour is one of these names, so the
 * recommendation engine (Phase 5) can reason about relationships instead of
 * free-text. Families drive compatibility rules later.
 */
export type ColourFamily = 'neutral' | 'earth' | 'cool' | 'warm'

export interface PaletteColour {
  name: string
  label: string
  hex: string
  family: ColourFamily
}

export const PALETTE: readonly PaletteColour[] = [
  { name: 'black', label: 'Black', hex: '#1c1c1c', family: 'neutral' },
  { name: 'white', label: 'White', hex: '#f7f7f5', family: 'neutral' },
  { name: 'grey', label: 'Grey', hex: '#8e8e8e', family: 'neutral' },
  { name: 'cream', label: 'Cream', hex: '#efe6d2', family: 'neutral' },
  { name: 'beige', label: 'Beige', hex: '#d6c3a1', family: 'earth' },
  { name: 'brown', label: 'Brown', hex: '#6f4e37', family: 'earth' },
  { name: 'olive', label: 'Olive', hex: '#6b6b3a', family: 'earth' },
  { name: 'navy', label: 'Navy', hex: '#1f2a44', family: 'cool' },
  { name: 'blue', label: 'Blue', hex: '#3d6fb6', family: 'cool' },
  { name: 'green', label: 'Green', hex: '#3f7d4e', family: 'cool' },
  { name: 'purple', label: 'Purple', hex: '#6c4a8c', family: 'cool' },
  { name: 'red', label: 'Red', hex: '#b8322f', family: 'warm' },
  { name: 'burgundy', label: 'Burgundy', hex: '#6a1d3c', family: 'warm' },
  { name: 'pink', label: 'Pink', hex: '#e3a1b4', family: 'warm' },
  { name: 'orange', label: 'Orange', hex: '#d9772b', family: 'warm' },
  { name: 'yellow', label: 'Yellow', hex: '#e5c447', family: 'warm' },
  // Common in-between colours (added 2026-12-15), warm to cool like a rainbow.
  { name: 'rust', label: 'Rust', hex: '#a4472a', family: 'earth' },
  { name: 'peach', label: 'Peach', hex: '#f3b995', family: 'warm' },
  { name: 'mustard', label: 'Mustard', hex: '#c8971f', family: 'warm' },
  { name: 'mint', label: 'Mint', hex: '#a6dcc1', family: 'cool' },
  { name: 'turquoise', label: 'Turquoise', hex: '#2fb8b0', family: 'cool' },
  { name: 'teal', label: 'Teal', hex: '#1d6f72', family: 'cool' },
  { name: 'sky-blue', label: 'Light blue', hex: '#8ec3e6', family: 'cool' },
  { name: 'lavender', label: 'Lavender', hex: '#b6a2d8', family: 'cool' },
  // Lighter and darker shades people name (added 2026-12-15).
  { name: 'light-grey', label: 'Light grey', hex: '#bebebe', family: 'neutral' },
  { name: 'charcoal', label: 'Charcoal', hex: '#4a4b4e', family: 'neutral' },
  { name: 'khaki', label: 'Khaki', hex: '#a89a6a', family: 'earth' },
  { name: 'coral', label: 'Coral', hex: '#ec7b6b', family: 'warm' },
  { name: 'maroon', label: 'Maroon', hex: '#7b2025', family: 'warm' },
  { name: 'magenta', label: 'Magenta', hex: '#c0307a', family: 'warm' },
  { name: 'dark-green', label: 'Dark green', hex: '#1f4d36', family: 'cool' },
  { name: 'royal-blue', label: 'Royal blue', hex: '#2c4fc0', family: 'cool' },
] as const

const BY_NAME = new Map(PALETTE.map((c) => [c.name, c]))

/** Common words people use, mapped onto the palette. */
const ALIASES: Record<string, string> = {
  'off white': 'cream', 'off-white': 'cream', ivory: 'cream', ecru: 'cream', 'egg shell': 'cream',
  tan: 'beige', sand: 'beige', camel: 'beige', stone: 'beige', nude: 'beige', taupe: 'beige',
  chocolate: 'brown', coffee: 'brown', mocha: 'brown',
  terracotta: 'rust', copper: 'rust', brick: 'rust', burnt: 'rust', 'burnt orange': 'rust',
  gray: 'grey', 'light grey': 'light-grey', 'light gray': 'light-grey', silver: 'light-grey', ash: 'light-grey', heather: 'light-grey', 'pale grey': 'light-grey',
  'dark grey': 'charcoal', 'dark gray': 'charcoal', slate: 'charcoal', graphite: 'charcoal', gunmetal: 'charcoal',
  jet: 'black', onyx: 'black',
  wine: 'burgundy', plum: 'burgundy', oxblood: 'maroon', 'dark red': 'maroon',
  salmon: 'coral',
  crimson: 'red', scarlet: 'red', cherry: 'red',
  'navy blue': 'navy', indigo: 'navy', 'midnight blue': 'navy', 'dark blue': 'navy',
  denim: 'blue', cobalt: 'royal-blue', 'royal blue': 'royal-blue', electric: 'royal-blue', 'electric blue': 'royal-blue',
  'sky blue': 'sky-blue', sky: 'sky-blue', 'light blue': 'sky-blue', 'baby blue': 'sky-blue', 'powder blue': 'sky-blue',
  aqua: 'turquoise', cyan: 'turquoise', 'sea green': 'teal', petrol: 'teal', peacock: 'teal', 'peacock blue': 'teal', 'teal blue': 'teal', 'teal green': 'teal', 'turquoise blue': 'turquoise',
  khakhi: 'khaki', 'khaki green': 'khaki', 'army green': 'olive', military: 'olive', sage: 'olive', moss: 'olive',
  emerald: 'green', 'bottle green': 'dark-green', forest: 'dark-green', 'forest green': 'dark-green', 'hunter green': 'dark-green', 'mint green': 'mint', pistachio: 'mint',
  lilac: 'lavender', violet: 'purple', mauve: 'lavender',
  blush: 'pink', rose: 'pink', fuchsia: 'magenta', 'hot pink': 'magenta', apricot: 'peach',
  gold: 'mustard', ochre: 'mustard', lemon: 'yellow',
  tangerine: 'orange', amber: 'orange',
}

/** The colour a whole phrase names exactly ("dark grey", "aqua"), for search. */
export function colourNamedBy(text: string): string | undefined {
  const t = text.toLowerCase().trim().replace(/\s+/g, ' ')
  return BY_NAME.has(t) ? t : ALIASES[t]
}

export function getColour(name: string | null | undefined): PaletteColour | undefined {
  return name ? BY_NAME.get(name) : undefined
}

/** Map free text ("Navy Blue", "off-white", "Light grey") onto a palette name, or undefined. */
export function normaliseColourName(input: string | null | undefined): string | undefined {
  if (!input) return undefined
  const text = input.toLowerCase().trim().replace(/\s+/g, ' ')
  if (BY_NAME.has(text)) return text
  if (ALIASES[text]) return ALIASES[text]
  // Strip modifiers like "light", "dark", "pale", "deep".
  const stripped = text.replace(/\b(light|dark|pale|deep|bright|dusty|muted|washed|faded)\b/g, '').trim()
  if (BY_NAME.has(stripped)) return stripped
  if (ALIASES[stripped]) return ALIASES[stripped]
  for (const word of stripped.split(' ').reverse()) {
    if (BY_NAME.has(word)) return word
    if (ALIASES[word]) return ALIASES[word]
  }
  return undefined
}

// ---------------------------------------------------------------- RGB → palette

type RGB = readonly [number, number, number]

export function hexToRgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** sRGB → CIELAB (D65), for perceptual distance. */
export function rgbToLab([r, g, b]: RGB): [number, number, number] {
  const lin = (c: number) => {
    const v = c / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  const [R, G, B] = [lin(r), lin(g), lin(b)]
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))]
}

const PALETTE_LAB = PALETTE.map((c) => ({ name: c.name, lab: rgbToLab(hexToRgb(c.hex)) }))

/** The palette colour perceptually closest to an RGB value. */
export function nearestPaletteColour(rgb: RGB): string {
  const [l, a, b] = rgbToLab(rgb)
  let best = PALETTE_LAB[0]!
  let bestDist = Infinity
  for (const c of PALETTE_LAB) {
    const d = (l - c.lab[0]) ** 2 + (a - c.lab[1]) ** 2 + (b - c.lab[2]) ** 2
    if (d < bestDist) {
      bestDist = d
      best = c
    }
  }
  return best.name
}
