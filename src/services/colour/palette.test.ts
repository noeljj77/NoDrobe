import { describe, expect, it } from 'vitest'
import { PALETTE, nearestPaletteColour, normaliseColourName } from './palette'

describe('normaliseColourName', () => {
  it.each([
    ['Navy', 'navy'],
    ['navy blue', 'navy'],
    ['Off-white', 'cream'],
    ['Light Grey', 'grey'],
    ['charcoal', 'grey'],
    ['Maroon', 'burgundy'],
    ['khaki', 'beige'],
    ['dark olive', 'olive'],
    ['washed denim', 'blue'],
    ['mustard', 'yellow'],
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
  })
})
