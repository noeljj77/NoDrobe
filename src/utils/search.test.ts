import { describe, expect, it } from 'vitest'
import { matchesWords } from './search'

describe('matchesWords', () => {
  const tee = ['White oversized tee', "Levi's", 'T-shirts', 'Tops', 'smart-casual']

  it.each(['tshirt', 't-shirt', 'T shirt', 't-sh', 'tees', 'levis', "levi's", 'levi’s', 'smart casual', 'white t-shirts', '  over ', ''])('finds the tee with “%s”', (q) => {
    expect(matchesWords(q, tee)).toBe(true)
  })

  it('matches the start of words, so shirts are not sweatshirts or T-shirts', () => {
    expect(matchesWords('shirt', ['Grey', 'Sweatshirts'])).toBe(false)
    expect(matchesWords('shirt', tee)).toBe(false)
    expect(matchesWords('shirt', ['Oxford', 'Shirts'])).toBe(true)
  })

  it('knows other names for the same thing', () => {
    expect(matchesWords('gray', ['grey marl'])).toBe(true)
    expect(matchesWords('pants', ['Navy trousers'])).toBe(true)
    expect(matchesWords('jumper', ['Cream sweater'])).toBe(true)
    expect(matchesWords('shoes', ['Loafers', 'Footwear'])).toBe(true)
  })

  it('needs every word, ignores accents, and treats one or many the same', () => {
    expect(matchesWords('white jeans', tee)).toBe(false)
    expect(matchesWords('cafe', ['Café blazer'])).toBe(true)
    expect(matchesWords('belts', ['Black belt'])).toBe(true)
  })

  it('reads Hindi and similar words whole, vowel signs included', () => {
    expect(matchesWords('लाल', ['नीला कुर्ता'])).toBe(false)
    expect(matchesWords('काला', ['नीला कुर्ता'])).toBe(false)
    expect(matchesWords('नीला', ['नीला कुर्ता'])).toBe(true)
    expect(matchesWords('कुर्', ['नीला कुर्ता'])).toBe(true)
  })
})
