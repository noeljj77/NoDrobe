import { describe, expect, it } from 'vitest'
import { indexCategories, type Category } from '@/features/clothing/types'
import type { WishlistItem } from './types'
import {
  EMPTY_WISHLIST_FORM,
  normaliseUrl,
  shopName,
  sortWishlist,
  splitCategory,
  summariseWishlist,
  toItemPrefill,
  toWishlistPayload,
  wishlistFormSchema,
  wishlistToFormValues,
} from './wishlist'

const cat = (id: string, parent: string | null): Category => ({
  id, slug: id, name: id, parent_id: parent, sort_order: 0, user_id: null, created_at: '2026-01-01',
})
const categories = indexCategories([cat('tops', null), cat('shirts', 'tops'), cat('footwear', null)])

const entry = (over: Partial<WishlistItem>): WishlistItem => ({
  id: over.name ?? 'x',
  user_id: 'u',
  name: 'Thing',
  image_path: null,
  thumbnail_path: null,
  category_id: null,
  brand: null,
  colour: null,
  estimated_price: null,
  product_url: null,
  priority: 'medium',
  purchase_status: 'wanted',
  notes: null,
  purchased_at: null,
  converted_item_id: null,
  created_at: '2026-12-01T10:00:00Z',
  updated_at: '2026-12-01T10:00:00Z',
  ...over,
})

describe('wishlist form', () => {
  it('needs only a name; validates price, colour and link', () => {
    expect(wishlistFormSchema.safeParse({ ...EMPTY_WISHLIST_FORM, name: 'Linen shirt' }).success).toBe(true)
    expect(wishlistFormSchema.safeParse(EMPTY_WISHLIST_FORM).success).toBe(false)
    const bad = (over: object) => wishlistFormSchema.safeParse({ ...EMPTY_WISHLIST_FORM, name: 'x', ...over }).success
    expect(bad({ estimated_price: '12.345' })).toBe(false)
    expect(bad({ estimated_price: '2,999' })).toBe(true)
    expect(bad({ colour: 'mauve-ish' })).toBe(false)
    expect(bad({ product_url: 'not a link' })).toBe(false)
    expect(bad({ product_url: 'javascript:alert(1)' })).toBe(false)
    expect(bad({ product_url: 'zara.com/in/linen-shirt' })).toBe(true)
  })

  it('stores a clean payload and round-trips', () => {
    const payload = toWishlistPayload({
      ...EMPTY_WISHLIST_FORM,
      name: '  Linen shirt ',
      category_id: 'shirts',
      estimated_price: '2,999',
      product_url: 'www.zara.com/in/shirt',
      brand: ' ',
    })
    expect(payload).toMatchObject({ name: 'Linen shirt', category_id: 'shirts', estimated_price: 2999, product_url: 'https://www.zara.com/in/shirt', brand: null, colour: null })
    expect(wishlistToFormValues(entry({ ...payload }))).toMatchObject({ name: 'Linen shirt', estimated_price: '2999', category_id: 'shirts' })
  })

  it('normalises links and names the shop', () => {
    expect(normaliseUrl(' zara.com ')).toBe('https://zara.com')
    expect(normaliseUrl('http://a.in')).toBe('http://a.in')
    expect(normaliseUrl('')).toBe('')
    expect(shopName('https://www.myntra.com/shirts/123')).toBe('myntra.com')
    expect(shopName(null)).toBeNull()
  })
})

describe('wishlist list', () => {
  it('sorts wanted by priority then newest, then purchases newest first', () => {
    const list = [
      entry({ name: 'low', priority: 'low' }),
      entry({ name: 'bought-old', purchase_status: 'purchased', purchased_at: '2026-11-01T00:00:00Z' }),
      entry({ name: 'high-old', priority: 'high', created_at: '2026-11-01T00:00:00Z' }),
      entry({ name: 'high-new', priority: 'high', created_at: '2026-12-05T00:00:00Z' }),
      entry({ name: 'bought-new', purchase_status: 'purchased', purchased_at: '2026-12-08T00:00:00Z' }),
    ]
    expect(sortWishlist(list).map((e) => e.name)).toEqual(['high-new', 'high-old', 'low', 'bought-new', 'bought-old'])
  })

  it('totals wanted prices and counts unpriced entries', () => {
    const summary = summariseWishlist([
      entry({ estimated_price: 1500 }),
      entry({ estimated_price: 2499.5 }),
      entry({}),
      entry({ estimated_price: 9999, purchase_status: 'purchased' }),
    ])
    expect(summary).toEqual({ wanted: 3, purchased: 1, wantedTotal: 3999.5, unpriced: 1 })
  })
})

describe('moving a purchase into the wardrobe', () => {
  it('splits a stored category into section and type', () => {
    expect(splitCategory('shirts', categories)).toEqual({ section: 'tops', type: 'shirts' })
    expect(splitCategory('footwear', categories)).toEqual({ section: 'footwear', type: '' })
    expect(splitCategory('gone', categories)).toEqual({ section: '', type: '' })
  })

  it('prefills the wardrobe form from the entry', () => {
    const values = toItemPrefill(
      entry({ name: 'Linen shirt', category_id: 'shirts', colour: 'white', brand: 'Zara', estimated_price: 2999, notes: 'Size M', purchase_status: 'purchased', purchased_at: '2026-12-07T15:00:00Z' }),
      categories,
      '2026-12-09',
    )
    expect(values).toMatchObject({ name: 'Linen shirt', category_id: 'tops', subcategory_id: 'shirts', primary_colour: 'white', brand: 'Zara', purchase_price: '2999', purchase_date: '2026-12-07', notes: 'Size M', laundry_status: 'clean' })
    expect(toItemPrefill(entry({}), categories, '2026-12-09').purchase_date).toBe('2026-12-09')
  })
})
