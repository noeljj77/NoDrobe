import { describe, expect, it } from 'vitest'
import { formatPrice } from '@/constants/currency'
import { suggestItemName } from './naming'

describe('suggestItemName', () => {
  it.each([
    ['Navy', { name: 'Shirts', slug: 'shirts' }, 'Navy shirt'],
    ['White', { name: 'T-shirts', slug: 't-shirts' }, 'White T-shirt'],
    ['Black', { name: 'Jeans', slug: 'jeans' }, 'Black jeans'],
    ['Brown', { name: 'Watches', slug: 'watches' }, 'Brown watch'],
    ['Cream', { name: 'Kurtas', slug: 'kurtas' }, 'Cream kurta'],
    ['White', { name: 'Sneakers', slug: 'sneakers' }, 'White sneakers'],
    [undefined, { name: 'Hoodies', slug: 'hoodies' }, 'Hoodie'],
  ] as const)('%s + %o → %s', (colour, sub, expected) => {
    expect(suggestItemName(colour, sub)).toBe(expected)
  })
  it('gives no suggestion without a type, or for "Other" types', () => {
    expect(suggestItemName('Navy', undefined)).toBe('')
    expect(suggestItemName('Navy', { name: 'Other accessories', slug: 'other-accessories' })).toBe('')
  })
})

describe('formatPrice', () => {
  it('formats rupees with Indian grouping', () => {
    expect(formatPrice(149999)).toBe('₹1,49,999')
    expect(formatPrice(1499.5)).toBe('₹1,499.50')
    expect(formatPrice(null)).toBe('')
  })
})
