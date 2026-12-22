import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, seedOutfit, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/**
 * Restoring into a wardrobe that moved on since the backup: an outfit planned again for the
 * same day by hand, wear history that was removed, and a piece whose photo is missing.
 */
let user: E2EUser
test.beforeAll(async () => {
  user = await createE2EUser('restore')
})
test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('restore finishes when an outfit was planned again, and adds missing photos', async ({ page }) => {
  const admin = adminClient()
  const shirt = (await seedItems(user, [{ name: 'Linen shirt', section: 'tops', type: 'shirts', colour: 'white' }])).get('Linen shirt')!
  const outfit = await seedOutfit(user, 'Office day', [{ id: shirt, role: 'top' }])
  await admin.from('outfit_calendar').insert({ user_id: user.id, outfit_id: outfit, scheduled_date: '2027-01-05' })

  const [items, outfits, pieces, categories] = await Promise.all([
    admin.from('clothing_items').select('*').eq('user_id', user.id),
    admin.from('outfits').select('*').eq('user_id', user.id),
    admin.from('outfit_items').select('*').eq('outfit_id', outfit),
    admin.from('clothing_categories').select('*').is('user_id', null),
  ])
  const at = new Date().toISOString()
  const photo = `${user.id}/items/${shirt}/old.png`
  const backup = {
    format: 'nodrobe-backup',
    version: 2,
    exportedAt: at,
    appVersion: '1.0.0',
    userId: user.id,
    includesPhotos: true,
    data: {
      categories: categories.data!.map((c) => ({ ...c, system: true })),
      items: items.data!.map((i) => ({ ...i, image_path: photo, thumbnail_path: photo })),
      outfits: outfits.data,
      outfitPieces: pieces.data,
      plans: [{ id: crypto.randomUUID(), outfit_id: outfit, scheduled_date: '2027-01-05', event_name: null, occasion: null, notes: null, created_at: at, updated_at: at }],
      wear: [{ id: crypto.randomUUID(), clothing_item_id: shirt, outfit_id: outfit, worn_on: '2026-11-02', created_at: at }],
      wishlist: [],
      settings: [],
    },
  }
  const zip = zipSync({ 'nodrobe.json': strToU8(JSON.stringify(backup)), [`photos/items/${shirt}/old.png`]: new Uint8Array(garmentPng(200, 250, '#f7f5ef', '#c9c2b4')) })

  await signIn(page, user)
  await page.goto('/settings/data')
  await page.getByLabel('Choose a backup file').setInputFiles({ name: 'backup.zip', mimeType: 'application/zip', buffer: Buffer.from(zip) })
  const sheet = page.getByRole('dialog', { name: 'Restore this backup?' })
  await expect(sheet.getByLabel(/Add missing photos/)).toBeChecked()
  await sheet.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByText('Backup restored: 1 added')).toBeVisible()

  const { data: after } = await admin.from('clothing_items').select('image_path, wear_count').eq('id', shirt).single()
  expect(after!.wear_count).toBe(1)
  expect((await admin.storage.from('wardrobe').download(after!.image_path!)).data!.size).toBeGreaterThan(0)
  expect((await admin.from('outfit_calendar').select('id').eq('user_id', user.id)).data).toHaveLength(1)
})
