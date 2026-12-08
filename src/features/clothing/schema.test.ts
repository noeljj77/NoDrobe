import { describe, expect, it } from 'vitest'
import { EMPTY_ITEM_FORM, itemFormSchema, toItemPayload, type ItemFormValues } from './schema'

const valid: ItemFormValues = { ...EMPTY_ITEM_FORM, name: ' White tee ', category_id: 'c1', subcategory_id: 's1' }

describe('itemFormSchema', () => {
  it('needs only name, category and type', () => {
    expect(itemFormSchema.safeParse(valid).success).toBe(true)
    const r = itemFormSchema.safeParse(EMPTY_ITEM_FORM)
    expect(r.success).toBe(false)
    if (!r.success) expect(r.error.issues.map((i) => i.path[0]).sort()).toEqual(['category_id', 'name', 'subcategory_id'])
  })

  it('validates price format', () => {
    for (const ok of ['1499', '1499.5', '1,499.50', '0']) expect(itemFormSchema.safeParse({ ...valid, purchase_price: ok }).success).toBe(true)
    for (const bad of ['-5', 'abc', '12.345']) expect(itemFormSchema.safeParse({ ...valid, purchase_price: bad }).success).toBe(false)
  })

  it('rejects unknown colours and future purchase dates', () => {
    expect(itemFormSchema.safeParse({ ...valid, primary_colour: 'chartreuse' }).success).toBe(false)
    expect(itemFormSchema.safeParse({ ...valid, purchase_date: '2999-01-01' }).success).toBe(false)
  })
})

describe('toItemPayload', () => {
  it('trims text, converts empties to null and parses price', () => {
    const p = toItemPayload({ ...valid, brand: '  ', purchase_price: '1,499.50', primary_colour: 'navy', secondary_colour: 'navy' })
    expect(p.name).toBe('White tee')
    expect(p.brand).toBeNull()
    expect(p.purchase_price).toBe(1499.5)
    expect(p.secondary_colour).toBeNull() // same as primary
  })
  it('de-duplicates tags', () => {
    expect(toItemPayload({ ...valid, occasions: ['casual', 'casual', 'college'] }).occasions).toEqual(['casual', 'college'])
  })
})
