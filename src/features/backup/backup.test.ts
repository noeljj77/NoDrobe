import { describe, expect, it } from 'vitest'
import { toCsv } from './csv'
import { backupSchema, BACKUP_FORMAT, BACKUP_VERSION, zipPhotoPath, type Backup, type BackupData } from './format'
import { accountIdMap, backupIds, findDuplicateIds, planImport, summarisePlan } from './plan'

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const T = '2026-12-01T10:00:00+00:00'
const TOPS = uuid(1)
const SHIRTS = uuid(2)
const MINE = uuid(3) // the user's own "Kurta sets"

function data(): BackupData {
  return {
    categories: [
      { id: TOPS, parent_id: null, name: 'Tops', slug: 'tops', sort_order: 1, system: true },
      { id: SHIRTS, parent_id: TOPS, name: 'Shirts', slug: 'shirts', sort_order: 1, system: true },
      { id: MINE, parent_id: TOPS, name: 'Kurta sets', slug: 'kurta-sets', sort_order: 9, system: false },
    ],
    items: [item(10, 'Linen shirt'), { ...item(11, 'Kurta'), subcategory_id: MINE }],
    outfits: [
      { id: uuid(20), name: 'Dinner', description: null, occasion: 'date', style: null, tags: [], colour_palette: [], is_favourite: false, rating: 4, source: 'manual', created_at: T, updated_at: T },
    ],
    outfitPieces: [
      { id: uuid(30), outfit_id: uuid(20), clothing_item_id: uuid(10), item_role: 'top', position: 0 },
      { id: uuid(31), outfit_id: uuid(20), clothing_item_id: uuid(99), item_role: 'bottom', position: 1 },
    ],
    plans: [{ id: uuid(40), outfit_id: uuid(20), scheduled_date: '2026-12-24', event_name: 'Party', occasion: null, notes: null, created_at: T, updated_at: T }],
    wear: [
      { id: uuid(50), clothing_item_id: uuid(10), outfit_id: null, worn_on: '2026-12-01', created_at: T },
      { id: uuid(51), clothing_item_id: uuid(98), outfit_id: null, worn_on: '2026-12-01', created_at: T },
    ],
    wishlist: [],
    settings: [{ setting_key: 'laundry.reminder', setting_value: { threshold: 5 } }],
  }
}

function item(n: number, name: string) {
  return {
    id: uuid(n), name, category_id: TOPS, subcategory_id: SHIRTS, image_path: `owner/items/${uuid(n)}/a.webp`, thumbnail_path: null,
    original_image_path: null, back_image_path: null, back_thumbnail_path: null, back_original_image_path: null,
    primary_colour: 'white', secondary_colour: null, brand: null, size: null, material: null, pattern: null, purchase_price: 1990,
    purchase_date: null, seasons: [], occasions: [], style_tags: [], description: null, notes: null, laundry_status: 'clean' as const,
    is_favourite: false, created_at: T, updated_at: T,
  }
}

const backup = (d: BackupData = data()): Backup => ({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: T, appVersion: '0.8.0', userId: uuid(500), includesPhotos: false, data: d })

/** An account with the built-in categories only (different ids from the backup's database). */
function emptyAccount(): BackupData {
  return {
    categories: [
      { id: uuid(1001), parent_id: null, name: 'Tops', slug: 'tops', sort_order: 1, system: true },
      { id: uuid(1002), parent_id: uuid(1001), name: 'Shirts', slug: 'shirts', sort_order: 1, system: true },
    ],
    items: [], outfits: [], outfitPieces: [], plans: [], wear: [], wishlist: [], settings: [],
  }
}

const same = (id: string) => id

describe('reading a backup', () => {
  it('accepts a valid backup and rejects a damaged one', () => {
    expect(backupSchema.safeParse(backup()).success).toBe(true)
    const broken = { ...backup(), data: { ...data(), items: [{ ...item(10, ''), laundry_status: 'dirty' }] } }
    expect(backupSchema.safeParse(broken).success).toBe(false)
    expect(backupSchema.safeParse({ ...backup(), format: 'something-else' }).success).toBe(false)
  })

  it('finds ids repeated inside the backup', () => {
    const d = data()
    d.items.push(item(10, 'Copy'))
    expect(findDuplicateIds(d)).toEqual(['1 id repeated in clothes'])
    expect(findDuplicateIds(data())).toEqual([])
  })

  it('keeps photos in a folder without the owner id', () => {
    expect(zipPhotoPath('owner/items/abc/v1.webp')).toBe('photos/items/abc/v1.webp')
  })
})

describe('planning an import', () => {
  it('into an empty account: matches built-in types, creates the user’s own, adds everything', () => {
    const plan = planImport(backup(), emptyAccount(), true, same)
    expect(plan.categories.map((c) => [c.name, c.parent_id])).toEqual([['Kurta sets', uuid(1001)]])
    expect(plan.items.add.map((i) => [i.name, i.category_id, i.subcategory_id])).toEqual([
      ['Linen shirt', uuid(1001), uuid(1002)],
      ['Kurta', uuid(1001), MINE],
    ])
    // The outfit keeps the piece that exists; the missing one is reported
    expect(plan.outfits.add[0]!.pieces.map((p) => p.clothing_item_id)).toEqual([uuid(10)])
    expect(plan.wear.add).toHaveLength(1)
    expect(plan.notes).toEqual(["1 outfit piece whose clothing isn't in the backup", "1 wear record for clothing that isn't in the backup"])
    expect(summarisePlan(plan)).toEqual({ add: 7, differ: 0, same: 0, photos: 0 })
  })

  it('restoring the same backup again changes nothing', () => {
    const first = planImport(backup(), emptyAccount(), true, same)
    const after: BackupData = {
      ...emptyAccount(),
      categories: [...emptyAccount().categories, ...first.categories],
      items: first.items.add,
      outfits: first.outfits.add.map(({ pieces: _p, ...o }) => o),
      outfitPieces: first.outfits.add.flatMap((o) => o.pieces),
      plans: first.plans.add,
      wear: first.wear.add,
      settings: first.settings.add,
    }
    const again = planImport(backup(), after, true, same)
    expect(again.categories).toEqual([])
    expect(summarisePlan(again)).toEqual({ add: 0, differ: 0, same: 6, photos: 0 })
  })

  it('reports records changed since the backup as conflicts, never as additions', () => {
    const here = emptyAccount()
    const first = planImport(backup(), here, true, same)
    here.items = first.items.add.map((i) => (i.name === 'Linen shirt' ? { ...i, laundry_status: 'worn' as const, updated_at: '2026-12-09T00:00:00Z' } : i))
    here.settings = [{ setting_key: 'laundry.reminder', setting_value: { threshold: 3 } }]
    const plan = planImport(backup(), here, true, same)
    expect(plan.items.differ.map((d) => [d.current.laundry_status, d.next.laundry_status])).toEqual([['worn', 'clean']])
    expect(plan.items.same).toBe(1)
    expect(plan.settings.differ).toHaveLength(1)
  })

  it('ignores a photo path difference (photos are re-uploaded under new names)', () => {
    const here = emptyAccount()
    here.categories.push({ ...data().categories[2]!, parent_id: uuid(1001) })
    here.items = planImport(backup(), here, true, same).items.add.map((i) => ({ ...i, image_path: 'other/path.webp' }))
    expect(planImport(backup(), here, true, same).items.same).toBe(2)
  })

  it('skips a second wear entry for the same piece and day', () => {
    const here = emptyAccount()
    here.items = planImport(backup(), here, true, same).items.add
    here.wear = [{ id: uuid(777), clothing_item_id: uuid(10), outfit_id: null, worn_on: '2026-12-01', created_at: T }]
    const plan = planImport(backup(), here, true, same)
    expect(plan.wear.add).toHaveLength(0)
    expect(plan.wear.same).toBe(1)
  })

  it('leaves a plan out when the outfit was planned again for that day by hand', () => {
    const here = emptyAccount()
    const first = planImport(backup(), here, true, same)
    here.items = first.items.add
    here.outfits = first.outfits.add.map(({ pieces: _p, ...o }) => o)
    here.plans = [{ ...first.plans.add[0]!, id: uuid(778) }]
    const plan = planImport(backup(), here, true, same)
    expect(plan.plans).toEqual({ add: [], differ: [], same: 1 })
    // Nor is another plan moved onto that day
    here.plans.push({ ...first.plans.add[0]!, scheduled_date: '2026-12-25' })
    expect(planImport(backup(), here, true, same).plans).toEqual({ add: [], differ: [], same: 1 })
  })

  it('offers the photos that pieces already here are missing, side by side', () => {
    const here = emptyAccount()
    const b = { ...backup(), includesPhotos: true }
    b.data.items[0] = { ...b.data.items[0]!, image_path: 'o/items/x/a.webp', thumbnail_path: 'o/items/x/t.webp', back_image_path: 'o/items/x/b.webp', back_thumbnail_path: null }
    const first = planImport(b, here, true, same).items.add
    here.items = first.map((i) => ({ ...i, back_image_path: null }))
    const plan = planImport(b, here, true, same)
    expect(plan.photos.items.map((i) => [i.id, i.image_path, i.back_image_path])).toEqual([[uuid(10), null, 'o/items/x/b.webp']])
    expect(summarisePlan(plan).photos).toBe(1)
    here.items = first
    expect(planImport(b, here, true, same).photos.items).toEqual([])
    expect(planImport({ ...b, includesPhotos: false }, { ...here, items: first.map((i) => ({ ...i, image_path: null, thumbnail_path: null })) }, true, same).photos.items).toEqual([])
  })

  it('does not ask about when the last backup was made', () => {
    const b = backup()
    b.data.settings = [{ setting_key: 'backup.last', setting_value: { at: T } }]
    const here = { ...emptyAccount(), settings: [{ setting_key: 'backup.last', setting_value: { at: '2026-12-20T00:00:00Z' } }] }
    expect(planImport(b, here, true, same).settings).toEqual({ add: [], differ: [], same: 1 })
  })

  it('into another account: new ids, stable across imports, references kept', async () => {
    const map = await accountIdMap(backupIds(data()), uuid(600))
    const again = await accountIdMap(backupIds(data()), uuid(600))
    const other = await accountIdMap(backupIds(data()), uuid(601))
    expect(map.get(uuid(10))).toBe(again.get(uuid(10)))
    expect(map.get(uuid(10))).not.toBe(other.get(uuid(10)))
    expect(map.get(uuid(10))).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)

    const plan = planImport(backup(), emptyAccount(), false, (id) => map.get(id)!)
    const shirt = plan.items.add.find((i) => i.name === 'Linen shirt')!
    expect(shirt.id).toBe(map.get(uuid(10)))
    expect(plan.outfits.add[0]!.pieces[0]!.clothing_item_id).toBe(shirt.id)
    expect(plan.plans.add[0]!.outfit_id).toBe(plan.outfits.add[0]!.id)
    expect(plan.items.add.find((i) => i.name === 'Kurta')!.subcategory_id).toBe(plan.categories[0]!.id)
  })
})

describe('CSV', () => {
  it('quotes, joins lists, and defuses formulas', () => {
    const csv = toCsv(
      [{ name: 'Shirt, white', tags: ['casual', 'summer'], note: '=HYPERLINK("x")', fav: true, price: null }],
      [
        { header: 'Name', value: (r) => r.name },
        { header: 'Tags', value: (r) => r.tags },
        { header: 'Note', value: (r) => r.note },
        { header: 'Favourite', value: (r) => r.fav },
        { header: 'Price', value: (r) => r.price },
      ],
    )
    expect(csv).toBe('\uFEFFName,Tags,Note,Favourite,Price\r\n"Shirt, white",casual; summer,"\'=HYPERLINK(""x"")",Yes,\r\n')
  })
})

describe('backup versions', () => {
  it('reads version 1 files, which have no back photos or originals', () => {
    const v2 = backup()
    const v1 = {
      ...v2,
      version: 1,
      data: {
        ...v2.data,
        items: v2.data.items.map(({ original_image_path: _o, back_image_path: _b, back_thumbnail_path: _t, back_original_image_path: _bo, ...rest }) => rest),
      },
    }
    const parsed = backupSchema.parse(v1)
    expect(parsed.version).toBe(1)
    expect(parsed.data.items[0]).toMatchObject({ back_image_path: null, back_thumbnail_path: null, original_image_path: null, back_original_image_path: null })
  })

  it('keeps back photos and originals in version 2 files', () => {
    const b = backup()
    b.data.items[0] = { ...b.data.items[0]!, back_image_path: 'owner/items/x/b-back.webp', back_thumbnail_path: 'owner/items/x/b-back-thumb.webp', original_image_path: 'owner/items/x/a-original.webp' }
    const parsed = backupSchema.parse(b)
    expect(BACKUP_VERSION).toBe(2)
    expect(parsed.data.items[0]).toMatchObject({ back_image_path: 'owner/items/x/b-back.webp', original_image_path: 'owner/items/x/a-original.webp' })
  })

  it('treats back photos and originals as photo files, not differences', () => {
    const here = emptyAccount()
    here.categories.push({ ...data().categories[2]!, parent_id: uuid(1001) })
    here.items = planImport(backup(), here, true, same).items.add.map((i) => ({
      ...i,
      back_image_path: 'other/items/x/b-back.webp',
      original_image_path: 'other/items/x/a-original.webp',
    }))
    expect(planImport(backup(), here, true, same).items.same).toBe(2)
  })
})
