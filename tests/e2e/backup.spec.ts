import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, seedOutfit, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/**
 * Back up one account with photos and restore it into another, on iPhone WebKit.
 */
let owner: E2EUser
let other: E2EUser

test.beforeAll(async () => {
  owner = await createE2EUser('backup-owner')
  other = await createE2EUser('backup-other')
  const admin = adminClient()
  const ids = await seedItems(owner, [
    { name: 'Linen shirt', section: 'tops', type: 'shirts', colour: 'white' },
    { name: 'Navy chinos', section: 'bottoms', type: 'chinos', colour: 'navy' },
  ])
  const shirt = ids.get('Linen shirt')!
  // A photo for the shirt
  const png = garmentPng(200, 250, '#f7f5ef', '#c9c2b4')
  const full = `${owner.id}/items/${shirt}/v1.png`
  const thumb = `${owner.id}/items/${shirt}/v1-thumb.png`
  for (const path of [full, thumb]) {
    const { error } = await admin.storage.from('wardrobe').upload(path, png, { contentType: 'image/png' })
    if (error) throw error
  }
  await admin.from('clothing_items').update({ image_path: full, thumbnail_path: thumb }).eq('id', shirt)
  const outfit = await seedOutfit(owner, 'Office day', [
    { id: shirt, role: 'top' },
    { id: ids.get('Navy chinos')!, role: 'bottom' },
  ])
  await admin.from('wear_history').insert([
    { user_id: owner.id, clothing_item_id: shirt, outfit_id: outfit, worn_on: '2026-11-02' },
    { user_id: owner.id, clothing_item_id: shirt, outfit_id: null, worn_on: '2026-11-20' },
  ])
  await admin.from('wishlist_items').insert({ user_id: owner.id, name: 'Corduroy overshirt', priority: 'high' })
})

test.afterAll(async () => {
  await deleteE2EUser(owner)
  await deleteE2EUser(other)
})

test('back up with photos, restore into another account, restoring again adds nothing', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  const admin = adminClient()

  // Owner makes a backup with photos
  await signIn(page, owner)
  await page.goto('/settings')
  await page.getByRole('link', { name: /Export & backup/ }).click()
  const downloading = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Create backup' }).click()
  const download = await downloading
  expect(download.suggestedFilename()).toMatch(/^nodrobe-backup-\d{4}-\d{2}-\d{2}\.zip$/)
  const file = await readFile((await download.path())!)
  // The backup is noted, for the monthly reminder on Home
  await expect(page.getByText(/Last backup: just now/)).toBeVisible()
  await expect
    .poll(async () => (await admin.from('application_settings').select('setting_key').eq('user_id', owner.id).eq('setting_key', 'backup.last')).data?.length)
    .toBe(1)

  // A file that isn't a backup is refused with a reason
  await page.getByLabel('Choose a backup file').setInputFiles({ name: 'notes.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  await expect(page.getByRole('alert')).toContainText("isn't a NoDrobe backup")

  // Sign out, sign in as someone else
  await page.goto('/settings')
  await page.getByRole('button', { name: 'Sign out' }).click()
  await expect(page).toHaveURL(/sign-in/)
  await page.getByLabel('Email').fill(other.email)
  await page.getByLabel('Password', { exact: true }).fill(other.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).not.toHaveURL(/sign-in/)
  await page.goto('/settings/data')

  // Preview before anything changes
  await page.getByLabel('Choose a backup file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer: file })
  const sheet = page.getByRole('dialog', { name: 'Restore this backup?' })
  await expect(sheet).toContainText('different account')
  await expect(sheet.getByRole('row', { name: /Clothes/ })).toContainText('2')
  await expect(sheet.getByRole('row', { name: /Wear history/ })).toContainText('2')
  expect((await admin.from('clothing_items').select('id').eq('user_id', other.id)).data).toHaveLength(0)

  await sheet.getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByText(/Backup restored: 6 added/)).toBeVisible()

  // Everything is in the new account, with its own ids, photos and wear counts
  const { data: items } = await admin.from('clothing_items').select('id, name, image_path, wear_count, last_worn_on').eq('user_id', other.id).order('name')
  expect(items!.map((i) => i.name)).toEqual(['Linen shirt', 'Navy chinos'])
  const shirt = items![0]!
  expect(shirt.image_path).toMatch(new RegExp(`^${other.id}/items/${shirt.id}/`))
  expect(shirt).toMatchObject({ wear_count: 2, last_worn_on: '2026-11-20' })
  const { data: photo } = await admin.storage.from('wardrobe').download(shirt.image_path!)
  expect(photo!.size).toBeGreaterThan(0)
  const { data: outfit } = await admin.from('outfits').select('name, outfit_items(clothing_item_id)').eq('user_id', other.id).single()
  expect(outfit!.outfit_items).toHaveLength(2)

  await page.goto('/wardrobe')
  await expect(page.getByRole('link', { name: /Linen shirt/ })).toBeVisible()

  // The same backup again is recognised
  await page.goto('/settings/data')
  await page.getByLabel('Choose a backup file').setInputFiles({ name: download.suggestedFilename(), mimeType: 'application/zip', buffer: file })
  await expect(sheet.getByRole('button', { name: 'Nothing to add' })).toBeDisabled()
  await sheet.getByRole('button', { name: 'Cancel' }).click()
})
