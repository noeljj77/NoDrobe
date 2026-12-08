import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { anonClient, categoryId, createUser, deleteUser, type TestUser } from './helpers'

let alice: TestUser
let bob: TestUser
let tops: string
let tshirts: string
let bottoms: string
let jeans: string
let footwear: string

beforeAll(async () => {
  alice = await createUser('alice', 'Alice Example')
  bob = await createUser('bob')
  tops = await categoryId(alice.client, 'tops')
  tshirts = await categoryId(alice.client, 't-shirts', 'tops')
  bottoms = await categoryId(alice.client, 'bottoms')
  jeans = await categoryId(alice.client, 'jeans', 'bottoms')
  footwear = await categoryId(alice.client, 'footwear')
})

afterAll(async () => {
  await deleteUser(alice)
  await deleteUser(bob)
})

async function addItem(user: TestUser, name: string, category: string, subcategory?: string) {
  const { data, error } = await user.client
    .from('clothing_items')
    .insert({ name, category_id: category, subcategory_id: subcategory ?? null })
    .select()
    .single()
  if (error) throw error
  return data
}

describe('profiles', () => {
  it('creates a profile with the display name on sign-up', async () => {
    const { data, error } = await alice.client.from('profiles').select('*').single()
    expect(error).toBeNull()
    expect(data?.id).toBe(alice.id)
    expect(data?.display_name).toBe('Alice Example')
  })

  it("does not expose other users' profiles", async () => {
    const { data } = await bob.client.from('profiles').select('*').eq('id', alice.id)
    expect(data).toEqual([])
  })
})

describe('categories', () => {
  it('provides the built-in category tree to every user', async () => {
    const { data, error } = await bob.client.from('clothing_categories').select('*').is('user_id', null)
    expect(error).toBeNull()
    expect(data!.filter((c) => c.parent_id === null).map((c) => c.slug).sort()).toEqual(
      ['accessories', 'bottoms', 'footwear', 'outerwear', 'tops', 'traditional'],
    )
    expect(data!.filter((c) => c.parent_id !== null).length).toBe(38)
  })

  it('lets a user add a custom subcategory that only they can see', async () => {
    const { error } = await alice.client
      .from('clothing_categories')
      .insert({ user_id: alice.id, parent_id: tops, name: 'Tank tops', slug: 'tank-tops' })
    expect(error).toBeNull()
    const { data: bobView } = await bob.client.from('clothing_categories').select('*').eq('slug', 'tank-tops')
    expect(bobView).toEqual([])
  })

  it('blocks editing built-in categories', async () => {
    const { data } = await alice.client.from('clothing_categories').update({ name: 'Hacked' }).eq('id', tops).select()
    expect(data).toEqual([])
  })
})

describe('clothing items and row level security', () => {
  it('isolates items between users', async () => {
    const item = await addItem(alice, 'White tee', tops, tshirts)
    expect(item.user_id).toBe(alice.id)
    expect(item.laundry_status).toBe('clean')
    expect(item.wear_count).toBe(0)

    const { data: seen } = await bob.client.from('clothing_items').select('*').eq('id', item.id)
    expect(seen).toEqual([])

    const { data: updated } = await bob.client.from('clothing_items').update({ name: 'Stolen' }).eq('id', item.id).select()
    expect(updated).toEqual([])

    const { data: deleted } = await bob.client.from('clothing_items').delete().eq('id', item.id).select()
    expect(deleted).toEqual([])
  })

  it('refuses inserts on behalf of another user', async () => {
    const { error } = await bob.client
      .from('clothing_items')
      .insert({ user_id: alice.id, name: 'Planted', category_id: tops })
    expect(error?.code).toBe('42501')
  })

  it('gives signed-out visitors no access', async () => {
    const { data, error } = await anonClient().from('clothing_items').select('*')
    expect(data ?? []).toEqual([])
    expect(error?.code).toBe('42501')
  })

  it('keeps wear statistics read-only for clients', async () => {
    const item = await addItem(alice, 'Grey hoodie', tops)
    const { error } = await alice.client.from('clothing_items').update({ wear_count: 99 } as never).eq('id', item.id)
    expect(error?.code).toBe('42501')
  })

  it('requires the subcategory to belong to the category', async () => {
    const { error } = await alice.client
      .from('clothing_items')
      .insert({ name: 'Mismatch', category_id: tops, subcategory_id: jeans })
    expect(error?.code).toBe('23514')
  })

  it('validates field constraints', async () => {
    const { error } = await alice.client.from('clothing_items').insert({ name: '   ', category_id: tops })
    expect(error?.code).toBe('23514')
    const { error: priceError } = await alice.client
      .from('clothing_items')
      .insert({ name: 'Negative', category_id: tops, purchase_price: -5 })
    expect(priceError?.code).toBe('23514')
  })
})

describe('outfits', () => {
  it("cannot include another user's clothing", async () => {
    const aliceItem = await addItem(alice, 'Alice jeans', bottoms, jeans)
    const { data: outfit } = await bob.client.from('outfits').insert({ name: 'Bob look' }).select().single()
    const { error } = await bob.client
      .from('outfit_items')
      .insert({ outfit_id: outfit!.id, clothing_item_id: aliceItem.id, item_role: 'bottom' })
    expect(error?.code).toBe('42501')
  })
})

describe('wear tracking', () => {
  it('records wear history and derives counts in the database', async () => {
    const top = await addItem(alice, 'Navy shirt', tops)
    const bottom = await addItem(alice, 'Beige chinos', bottoms)
    const shoes = await addItem(alice, 'White sneakers', footwear)
    const { data: outfit } = await alice.client.from('outfits').insert({ name: 'College' }).select().single()
    await alice.client.from('outfit_items').insert([
      { outfit_id: outfit!.id, clothing_item_id: top.id, item_role: 'top' },
      { outfit_id: outfit!.id, clothing_item_id: bottom.id, item_role: 'bottom' },
      { outfit_id: outfit!.id, clothing_item_id: shoes.id, item_role: 'footwear' },
    ])

    const first = await alice.client.rpc('mark_outfit_worn', { p_outfit_id: outfit!.id, p_worn_on: '2026-12-01' })
    expect(first.error).toBeNull()
    expect(first.data).toBe(3)

    // Same day again: no duplicates.
    const again = await alice.client.rpc('mark_outfit_worn', { p_outfit_id: outfit!.id, p_worn_on: '2026-12-01' })
    expect(again.data).toBe(0)

    // Another day, also moving the clothes to the laundry.
    await alice.client.rpc('mark_outfit_worn', {
      p_outfit_id: outfit!.id,
      p_worn_on: '2026-12-05',
      p_set_status: 'in_laundry',
    })

    const { data: items } = await alice.client
      .from('clothing_items')
      .select('id, wear_count, last_worn_on, laundry_status')
      .in('id', [top.id, bottom.id, shoes.id])
    for (const it of items!) {
      expect(it.wear_count).toBe(2)
      expect(it.last_worn_on).toBe('2026-12-05')
      expect(it.laundry_status).toBe('in_laundry')
    }

    // Undoing a wear recomputes the stats.
    await alice.client.from('wear_history').delete().eq('clothing_item_id', top.id).eq('worn_on', '2026-12-05')
    const { data: topAfter } = await alice.client.from('clothing_items').select('wear_count, last_worn_on').eq('id', top.id).single()
    expect(topAfter).toEqual({ wear_count: 1, last_worn_on: '2026-12-01' })
  })

  it('leaves laundry status alone unless asked', async () => {
    const item = await addItem(alice, 'Black tee', tops)
    await alice.client.rpc('mark_items_worn', { p_item_ids: [item.id], p_worn_on: '2026-12-02' })
    const { data } = await alice.client.from('clothing_items').select('laundry_status').eq('id', item.id).single()
    expect(data?.laundry_status).toBe('clean')
  })

  it('rejects future dates and foreign items', async () => {
    const item = await addItem(alice, 'Future tee', tops)
    const future = await alice.client.rpc('mark_items_worn', { p_item_ids: [item.id], p_worn_on: '2999-01-01' })
    expect(future.error?.code).toBe('22023')
    const foreign = await bob.client.rpc('mark_items_worn', { p_item_ids: [item.id], p_worn_on: '2026-12-01' })
    expect(foreign.error?.code).toBe('P0002')
  })
})

describe('calendar', () => {
  it('prevents planning the same outfit twice on one day', async () => {
    const { data: outfit } = await alice.client.from('outfits').insert({ name: 'Dinner' }).select().single()
    const plan = { outfit_id: outfit!.id, scheduled_date: '2026-12-18', event_name: 'Dinner' }
    expect((await alice.client.from('outfit_calendar').insert(plan)).error).toBeNull()
    expect((await alice.client.from('outfit_calendar').insert(plan)).error?.code).toBe('23505')
  })
})

describe('photo storage', () => {
  const file = () => new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'image/webp' })

  it('allows uploads only into your own folder', async () => {
    const own = await alice.client.storage.from('wardrobe').upload(`${alice.id}/items/test/photo.webp`, file(), { upsert: true })
    expect(own.error).toBeNull()
    const foreign = await alice.client.storage.from('wardrobe').upload(`${bob.id}/items/test/photo.webp`, file())
    expect(foreign.error).not.toBeNull()
  })

  it("keeps photos private from other users and the public", async () => {
    const path = `${alice.id}/items/test/photo.webp`
    const bobDownload = await bob.client.storage.from('wardrobe').download(path)
    expect(bobDownload.error).not.toBeNull()

    const bobSigned = await bob.client.storage.from('wardrobe').createSignedUrl(path, 60)
    expect(bobSigned.error).not.toBeNull()

    const publicUrl = alice.client.storage.from('wardrobe').getPublicUrl(path).data.publicUrl
    expect((await fetch(publicUrl)).ok).toBe(false)

    const aliceSigned = await alice.client.storage.from('wardrobe').createSignedUrl(path, 60)
    expect(aliceSigned.error).toBeNull()
    expect((await fetch(aliceSigned.data!.signedUrl)).ok).toBe(true)
  })

  it('rejects non-image uploads', async () => {
    const res = await alice.client.storage
      .from('wardrobe')
      .upload(`${alice.id}/items/test/notes.txt`, new Blob(['hi'], { type: 'text/plain' }))
    expect(res.error).not.toBeNull()
  })
})
