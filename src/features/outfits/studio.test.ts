import { beforeEach, describe, expect, it } from 'vitest'
import { indexCategories, type Category, type ClothingItem } from '@/features/clothing/types'
import { addRow, loadLayout, optionsFor, rowsFromSelection, saveLayout, selectionOf, shuffleRows, startRows } from './studio'

const cat = (id: string): Category => ({ id, slug: id, name: id, parent_id: null, sort_order: 0, user_id: null, created_at: '' })
const categories = indexCategories([cat('tops'), cat('bottoms'), cat('footwear'), cat('accessories'), cat('traditional')])
const item = (id: string, category_id: string, laundry_status = 'clean') => ({ id, name: id, category_id, subcategory_id: null, laundry_status }) as ClothingItem
const items = [
  item('tee', 'tops', 'in_laundry'), item('shirt', 'tops'), item('polo', 'tops'),
  item('jeans', 'bottoms'), item('watch', 'accessories'), item('ring', 'accessories'), item('saree', 'traditional'),
]
const roles = (rows: { role: string }[]) => rows.map((r) => r.role)
const worn = (rows: { itemId: string | null }[]) => rows.map((r) => r.itemId)

describe('the outfit editor rows', () => {
  beforeEach(() => localStorage.clear())

  it('starts with a piece in every slot, clean ones first, and says which slot is empty', () => {
    const rows = startRows(['top', 'bottom', 'footwear', 'outerwear'], items, categories)
    expect(roles(rows)).toEqual(['top', 'bottom', 'footwear'])
    expect(worn(rows)).toEqual(['shirt', 'jeans', null])
    expect(selectionOf(rows)).toEqual([{ itemId: 'shirt', role: 'top' }, { itemId: 'jeans', role: 'bottom' }])
  })

  it('builds around a chosen piece, which stays when shuffling', () => {
    const rows = startRows(['top', 'bottom'], items, categories, items[2])
    expect(worn(rows)).toEqual(['polo', 'jeans'])
    expect(worn(shuffleRows(rows, items, categories, () => 0))[0]).toBe('polo')
  })

  it('never offers a piece another row wears', () => {
    const rows = addRow(addRow([], 'accessory', 'watch'), 'accessory', 'ring')
    expect(optionsFor(rows[0]!, rows, items, categories).map((i) => i.id)).toEqual(['watch'])
  })

  it('swaps top and bottom for a full outfit, and back', () => {
    const rows = addRow(startRows(['top', 'bottom', 'footwear'], items, categories), 'full_body', 'saree')
    expect(roles(rows)).toEqual(['full_body', 'footwear'])
    expect(roles(addRow(rows, 'top', 'shirt'))).toEqual(['top', 'footwear'])
  })

  it('shuffles to a different, clean piece and keeps what has no alternative', () => {
    const rows = startRows(['top', 'bottom'], items, categories)
    expect(worn(shuffleRows(rows, items, categories, () => 0.99))).toEqual(['polo', 'jeans'])
  })

  it('opens a saved outfit top to toe', () => {
    expect(roles(rowsFromSelection([{ itemId: 'watch', role: 'accessory' }, { itemId: 'tee', role: 'top' }]))).toEqual(['top', 'accessory'])
  })

  it('remembers the rows for next time, ignoring anything odd', () => {
    expect(loadLayout()).toEqual(['top', 'bottom', 'footwear'])
    saveLayout(addRow(startRows(['top', 'bottom'], items, categories), 'accessory', 'watch'))
    expect(loadLayout()).toEqual(['top', 'bottom', 'accessory'])
    localStorage.setItem('nodrobe.outfit.rows', '["hat", 3]')
    expect(loadLayout()).toEqual(['top', 'bottom', 'footwear'])
  })
})
