import { describe, expect, it } from 'vitest'
import { parsePrice } from './price'

describe('parsePrice', () => {
  it.each([
    ['1499', 1499],
    [' 1499.50 ', 1499.5],
    ['1,499', 1499],
    ['1,50,000', 150000],
    ['1,234,567.89', 1234567.89],
  ])('reads %s', (typed, price) => expect(parsePrice(typed)).toBe(price))

  it('reads a decimal comma as a decimal point, not a hundred times more', () => {
    expect(parsePrice('1499,50')).toBe(1499.5)
    expect(parsePrice('12,5')).toBe(12.5)
  })

  it.each(['', 'abc', '-5', '1e9', '1,2,3', '1.499,50', '1499,', '12.345', '12345678901'])('refuses %j', (typed) => expect(parsePrice(typed)).toBeNull())
})
