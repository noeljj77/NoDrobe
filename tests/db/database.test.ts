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

  it('stores an optional back photo and the uncut originals, for the owner only', async () => {
    const dir = `${alice.id}/items/${crypto.randomUUID()}`
    const photos = {
      image_path: `${dir}/a1.webp`,
      thumbnail_path: `${dir}/a1-thumb.webp`,
      original_image_path: `${dir}/a1-original.webp`,
      back_image_path: `${dir}/b1-back.webp`,
      back_thumbnail_path: `${dir}/b1-back-thumb.webp`,
      back_original_image_path: `${dir}/b1-back-original.webp`,
    }
    const { data: item, error } = await alice.client
      .from('clothing_items')
      .insert({ name: 'Printed tee', category_id: tops, ...photos })
      .select()
      .single()
    expect(error).toBeNull()
    expect(item).toMatchObject(photos)

    const { data: cleared, error: clearError } = await alice.client
      .from('clothing_items')
      .update({ back_image_path: null, back_thumbnail_path: null, back_original_image_path: null, original_image_path: null })
      .eq('id', item!.id)
      .select()
      .single()
    expect(clearError).toBeNull()
    expect(cleared).toMatchObject({ back_image_path: null, back_thumbnail_path: null, original_image_path: null, image_path: photos.image_path })

    const { data: stolen } = await bob.client.from('clothing_items').update({ back_image_path: 'x' }).eq('id', item!.id).select()
    expect(stolen).toEqual([])

    for (const column of ['back_image_path', 'back_thumbnail_path', 'original_image_path', 'back_original_image_path'] as const) {
      const { error: tooLong } = await alice.client
        .from('clothing_items')
        .update({ [column]: 'x'.repeat(301) } as Record<typeof column, string>)
        .eq('id', item!.id)
      expect(tooLong?.code, column).toBe('23514')
    }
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

describe('save_outfit', () => {
  const save = (user: TestUser, args: { id?: string | null; name: string; items: { item_id: string; role: string }[]; rating?: number }) =>
    user.client.rpc('save_outfit', {
      p_outfit_id: (args.id ?? null) as unknown as string,
      p_name: args.name,
      p_items: args.items,
      ...(args.rating ? { p_rating: args.rating } : {}),
    })

  it('creates an outfit with its items and colour palette in one call', async () => {
    const tee = await addItem(alice, 'Palette tee', tops, tshirts)
    const denim = await addItem(alice, 'Palette denim', bottoms, jeans)
    await alice.client.from('clothing_items').update({ primary_colour: 'white' }).eq('id', tee.id)
    await alice.client.from('clothing_items').update({ primary_colour: 'blue' }).eq('id', denim.id)

    const { data: id, error } = await save(alice, { name: '  Weekend  ', items: [{ item_id: tee.id, role: 'top' }, { item_id: denim.id, role: 'bottom' }], rating: 4 })
    expect(error).toBeNull()
    const { data: outfit } = await alice.client.from('outfits').select('name, colour_palette, rating, outfit_items(clothing_item_id, item_role, position)').eq('id', id!).single()
    expect(outfit?.name).toBe('Weekend')
    expect(outfit?.colour_palette).toEqual(['white', 'blue'])
    expect(outfit?.rating).toBe(4)
    expect(outfit?.outfit_items.sort((a, b) => a.position - b.position).map((i) => i.item_role)).toEqual(['top', 'bottom'])
  })

  it('replaces the items when an outfit is updated', async () => {
    const a = await addItem(alice, 'Swap A', tops, tshirts)
    const b = await addItem(alice, 'Swap B', tops, tshirts)
    const { data: id } = await save(alice, { name: 'Swap', items: [{ item_id: a.id, role: 'top' }] })
    const { error } = await save(alice, { id, name: 'Swap 2', items: [{ item_id: b.id, role: 'top' }] })
    expect(error).toBeNull()
    const { data: rows } = await alice.client.from('outfit_items').select('clothing_item_id').eq('outfit_id', id!)
    expect(rows?.map((r) => r.clothing_item_id)).toEqual([b.id])
  })

  it("rejects empty outfits, repeated items and other people's clothes, leaving nothing behind", async () => {
    const mine = await addItem(alice, 'Mine', tops, tshirts)
    const theirs = await addItem(bob, 'Theirs', tops, tshirts)
    const before = await alice.client.from('outfits').select('id', { count: 'exact', head: true })

    expect((await save(alice, { name: 'Empty', items: [] })).error).not.toBeNull()
    expect((await save(alice, { name: 'Twice', items: [{ item_id: mine.id, role: 'top' }, { item_id: mine.id, role: 'top' }] })).error).not.toBeNull()
    expect((await save(alice, { name: 'Sneaky', items: [{ item_id: mine.id, role: 'top' }, { item_id: theirs.id, role: 'top' }] })).error).not.toBeNull()

    const after = await alice.client.from('outfits').select('id', { count: 'exact', head: true })
    expect(after.count).toBe(before.count)
  })

  it("cannot update another user's outfit", async () => {
    const item = await addItem(alice, 'Owned', tops, tshirts)
    const { data: id } = await save(alice, { name: 'Private', items: [{ item_id: item.id, role: 'top' }] })
    const bobItem = await addItem(bob, 'Bob tee', tops, tshirts)
    const { error } = await save(bob, { id, name: 'Hijacked', items: [{ item_id: bobItem.id, role: 'top' }] })
    expect(error?.message).toMatch(/not found/i)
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

describe('recommendation_history', () => {
  const log = (user: TestUser, key: string, itemIds: string[]) =>
    user.client.from('recommendation_history').insert({ combination_key: key, item_ids: itemIds, recommendation_mode: 'random', score: 81.5 }).select('id').single()

  it('records a suggestion and links it to the outfit it was saved as', async () => {
    const tee = await addItem(alice, 'Suggested tee', tops, tshirts)
    const { data: row, error } = await log(alice, tee.id, [tee.id])
    expect(error).toBeNull()
    const { data: outfitId } = await alice.client.rpc('save_outfit', { p_outfit_id: null as unknown as string, p_name: 'From Discover', p_items: [{ item_id: tee.id, role: 'top' }] })
    const { error: linkError } = await alice.client.from('recommendation_history').update({ saved_outfit_id: outfitId! }).eq('id', row!.id)
    expect(linkError).toBeNull()
    const { data } = await alice.client.from('recommendation_history').select('saved_outfit_id, score').eq('id', row!.id).single()
    expect(data).toEqual({ saved_outfit_id: outfitId, score: 81.5 })
  })

  it("is private, can't be rewritten, and clearing only removes your own", async () => {
    const tee = await addItem(alice, 'Private tee', tops, tshirts)
    const { data: row } = await log(alice, `${tee.id}-private`, [tee.id])
    const { data: seen } = await bob.client.from('recommendation_history').select('id').eq('id', row!.id)
    expect(seen).toEqual([])

    const { error: rewrite } = await alice.client.from('recommendation_history').update({ combination_key: 'tampered' }).eq('id', row!.id)
    expect(rewrite).not.toBeNull()

    const bobTee = await addItem(bob, 'Bob tee', tops, tshirts)
    await log(bob, bobTee.id, [bobTee.id])
    const { error: clearError } = await alice.client.from('recommendation_history').delete().not('id', 'is', null)
    expect(clearError).toBeNull()
    const { count: aliceLeft } = await alice.client.from('recommendation_history').select('*', { count: 'exact', head: true })
    const { count: bobLeft } = await bob.client.from('recommendation_history').select('*', { count: 'exact', head: true })
    expect(aliceLeft).toBe(0)
    expect(bobLeft).toBe(1)
  })
})

describe('application_settings', () => {
  it('stores private per-user settings; only the value can change', async () => {
    const { error } = await alice.client.from('application_settings').insert({ setting_key: 'laundry.reminder', setting_value: { enabled: true, threshold: 5 } })
    expect(error).toBeNull()
    const { data: updated } = await alice.client.from('application_settings').update({ setting_value: { enabled: true, threshold: 8 } }).eq('setting_key', 'laundry.reminder').select('setting_value')
    expect(updated).toEqual([{ setting_value: { enabled: true, threshold: 8 } }])

    const { error: renameError } = await alice.client.from('application_settings').update({ setting_key: 'other.key' }).eq('setting_key', 'laundry.reminder')
    expect(renameError).not.toBeNull()
    const { data: bobSees } = await bob.client.from('application_settings').select('*')
    expect(bobSees).toEqual([])
    const { error: badKey } = await alice.client.from('application_settings').insert({ setting_key: 'Bad Key!', setting_value: true })
    expect(badKey).not.toBeNull()
  })
})

describe('wishlist_items', () => {
  it('is private, validates links and keeps purchase dates consistent', async () => {
    const { data: created, error } = await alice.client
      .from('wishlist_items')
      .insert({ name: 'Linen shirt', category_id: tops, estimated_price: 2999, product_url: 'https://example.com/shirt', priority: 'high' })
      .select()
      .single()
    expect(error).toBeNull()
    expect(created).toMatchObject({ purchase_status: 'wanted', purchased_at: null, thumbnail_path: null })

    expect((await bob.client.from('wishlist_items').select('*')).data).toEqual([])
    const { data: bobUpdate } = await bob.client.from('wishlist_items').update({ name: 'Mine now' }).eq('id', created!.id).select()
    expect(bobUpdate).toEqual([])

    const badLink = await alice.client.from('wishlist_items').insert({ name: 'x', product_url: 'javascript:alert(1)' })
    expect(badLink.error).not.toBeNull()
    const datedButWanted = await alice.client.from('wishlist_items').update({ purchased_at: new Date().toISOString() }).eq('id', created!.id)
    expect(datedButWanted.error).not.toBeNull()

    const { error: photoError } = await alice.client
      .from('wishlist_items')
      .update({ image_path: `${alice.id}/wishlist/${created!.id}/a.webp`, thumbnail_path: `${alice.id}/wishlist/${created!.id}/a-thumb.webp` })
      .eq('id', created!.id)
    expect(photoError).toBeNull()
  })

  it('links a bought entry to the wardrobe item made from it', async () => {
    const { data: entry } = await alice.client.from('wishlist_items').insert({ name: 'Grey tee' }).select().single()
    const { data: item } = await alice.client.from('clothing_items').insert({ name: 'Grey tee', category_id: tops, subcategory_id: tshirts }).select().single()
    const { data: linked, error } = await alice.client
      .from('wishlist_items')
      .update({ purchase_status: 'purchased', purchased_at: new Date().toISOString(), converted_item_id: item!.id })
      .eq('id', entry!.id)
      .select()
      .single()
    expect(error).toBeNull()
    expect(linked!.converted_item_id).toBe(item!.id)

    // Deleting the wardrobe item keeps the wishlist entry, unlinked.
    await alice.client.from('clothing_items').delete().eq('id', item!.id)
    const { data: after } = await alice.client.from('wishlist_items').select('converted_item_id, purchase_status').eq('id', entry!.id).single()
    expect(after).toEqual({ converted_item_id: null, purchase_status: 'purchased' })
  })

  it('stores wishlist photos only in your own folder', async () => {
    const file = new Blob([new Uint8Array([82, 73, 70, 70])], { type: 'image/webp' })
    expect((await alice.client.storage.from('wardrobe').upload(`${alice.id}/wishlist/test/p.webp`, file, { upsert: true })).error).toBeNull()
    expect((await alice.client.storage.from('wardrobe').upload(`${bob.id}/wishlist/test/p.webp`, file)).error).not.toBeNull()
  })
})

describe('problem_reports', () => {
  it('lets each person add, read and delete only their own reports', async () => {
    const { data: mine, error } = await alice.client
      .from('problem_reports')
      .insert({ area: 'upload', message: 'Upload stalled', detail: 'at 59%', app_version: '1.0.0', device: 'iPhone' })
      .select()
      .single()
    expect(error).toBeNull()
    expect(mine!.user_id).toBe(alice.id)

    // Bob can't see it, delete it, or file one as Alice
    expect((await bob.client.from('problem_reports').select('id')).data).toEqual([])
    await bob.client.from('problem_reports').delete().eq('id', mine!.id)
    expect((await alice.client.from('problem_reports').select('id')).data).toHaveLength(1)
    const forged = await bob.client.from('problem_reports').insert({ area: 'x', message: 'y', user_id: alice.id } as never)
    expect(forged.error).not.toBeNull()

    // Reports can't be changed, and signed-out visitors can't add any
    const edit = await alice.client.from('problem_reports').update({ message: 'changed' }).eq('id', mine!.id).select()
    expect(edit.data ?? []).toHaveLength(0)
    expect((await anonClient().from('problem_reports').insert({ area: 'x', message: 'y' })).error).not.toBeNull()

    await alice.client.from('problem_reports').delete().eq('id', mine!.id)
    expect((await alice.client.from('problem_reports').select('id')).data).toEqual([])
  })

  it('keeps only the newest 200 per person', async () => {
    const rows = Array.from({ length: 205 }, (_, i) => ({ area: 'test', message: `report ${i}` }))
    for (let i = 0; i < rows.length; i += 50) {
      const { error } = await bob.client.from('problem_reports').insert(rows.slice(i, i + 50))
      expect(error).toBeNull()
    }
    const { count } = await bob.client.from('problem_reports').select('id', { count: 'exact', head: true })
    expect(count).toBe(200)
    await bob.client.from('problem_reports').delete().neq('id', '00000000-0000-0000-0000-000000000000')
  })
})
