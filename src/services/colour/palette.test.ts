import { describe, expect, it } from 'vitest'
import { PALETTE, nearestPaletteColour, normaliseColourName } from './palette'

describe('normaliseColourName', () => {
  it.each([
    ['Navy', 'navy'],
    ['navy blue', 'navy'],
    ['Off-white', 'cream'],
    ['Light Grey', 'light-grey'],
    ['charcoal', 'charcoal'],
    ['dark grey', 'charcoal'],
    ['Maroon', 'maroon'],
    ['wine', 'burgundy'],
    ['khaki', 'khaki'],
    ['tan', 'beige'],
    ['dark blue', 'navy'],
    ['bottle green', 'dark-green'],
    ['royal blue', 'royal-blue'],
    ['dark olive', 'olive'],
    ['washed denim', 'blue'],
    ['mustard', 'mustard'],
    ['Turquoise', 'turquoise'],
    ['aqua', 'turquoise'],
    ['light blue', 'sky-blue'],
    ['Sky Blue', 'sky-blue'],
    ['lilac', 'lavender'],
    ['terracotta', 'rust'],
    ['peacock blue', 'teal'],
  ])('%s → %s', (input, expected) => {
    expect(normaliseColourName(input)).toBe(expected)
  })

  it('returns undefined for unknown text', () => {
    expect(normaliseColourName('iridescent')).toBeUndefined()
    expect(normaliseColourName('')).toBeUndefined()
  })
})

describe('nearestPaletteColour', () => {
  it('maps each palette colour to itself', () => {
    for (const c of PALETTE) {
      const n = parseInt(c.hex.slice(1), 16)
      expect(nearestPaletteColour([(n >> 16) & 255, (n >> 8) & 255, n & 255])).toBe(c.name)
    }
  })
  it('maps typical garment colours sensibly', () => {
    expect(nearestPaletteColour([255, 255, 255])).toBe('white')
    expect(nearestPaletteColour([0, 0, 0])).toBe('black')
    expect(nearestPaletteColour([20, 30, 70])).toBe('navy')
    expect(nearestPaletteColour([200, 180, 140])).toBe('beige')
    expect(nearestPaletteColour([120, 120, 120])).toBe('grey')
    expect(nearestPaletteColour([64, 200, 190])).toBe('turquoise')
    expect(nearestPaletteColour([150, 200, 235])).toBe('sky-blue')
    // Near-white and pale grey shirts stay white and grey, not a pastel
    expect(nearestPaletteColour([236, 240, 243])).toBe('white')
    expect(nearestPaletteColour([190, 192, 196])).toBe('light-grey')
    // Black clothes photograph a little lighter than black; they stay black
    expect(nearestPaletteColour([38, 38, 40])).toBe('black')
  })
})
