import { describe, expect, it } from 'vitest'
import { slugify } from './categories'

describe('slugify', () => {
  it.each([
    ['Kurta sets', 'kurta-sets'],
    ['  Polo  Shirts! ', 'polo-shirts'],
    ['Café wear', 'cafe-wear'],
    ['T-shirts (long)', 't-shirts-long'],
  ])('%s → %s', (name, slug) => expect(slugify(name)).toBe(slug))

  it('falls back to a generated slug when nothing is left', () => {
    expect(slugify('✨✨')).toMatch(/^type-[0-9a-f]{6}$/)
  })
})
