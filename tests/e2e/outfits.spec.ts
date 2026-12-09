import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from './fixtures'

/**
 * Outfit Studio journey on iPhone WebKit: build an outfit slot by slot,
 * save, wear it, duplicate, swap a piece, and delete.
 */
test.describe.configure({ mode: 'serial' })

let user: E2EUser
let ids: Map<string, string>

test.beforeAll(async () => {
  user = await createE2EUser('outfits')
  ids = await seedItems(user, [
    { name: 'White tee', section: 'tops', type: 't-shirts', colour: 'white' },
    { name: 'Blue oxford shirt', section: 'tops', type: 'shirts', colour: 'blue' },
    { name: 'Black jeans', section: 'bottoms', type: 'jeans', colour: 'black' },
    { name: 'White sneakers', section: 'footwear', type: 'sneakers', colour: 'white' },
    { name: 'Steel watch', section: 'accessories', type: 'watches', colour: 'grey' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('build, wear, duplicate, edit and delete an outfit', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/outfits')
  await page.getByRole('link', { name: 'Create your first outfit' }).click()

  const pick = async (slot: string, piece: string) => {
    await page.getByRole('button', { name: slot }).click()
    const sheet = page.getByRole('dialog')
    await sheet.getByRole('button', { name: piece }).click()
    await expect(sheet).toBeHidden()
  }

  // Build top → bottom → footwear → accessory
  await pick('Choose a top', 'White tee')
  await pick('Choose a bottom', 'Black jeans')
  await pick('Choose footwear', 'White sneakers')
  await pick('Accessory', 'Steel watch')
  await expect(page.getByRole('heading', { name: /Pieces/ })).toContainText('4')

  // Name is suggested from colours + occasion
  await page.getByRole('group', { name: 'Occasion' }).getByRole('button', { name: 'Casual', exact: true }).click()
  await expect(page.getByLabel('Name')).toHaveValue('White & black casual')
  await page.getByRole('radio', { name: '4 stars' }).check({ force: true })
  await page.getByRole('button', { name: 'Save outfit' }).click()

  // Detail
  await expect(page.getByRole('heading', { level: 1, name: 'White & black casual' })).toBeVisible()
  const outfitId = page.url().split('/').pop()!
  await page.getByRole('button', { name: 'Wear this today' }).click()
  await expect(page.getByRole('button', { name: 'Worn today' })).toBeDisabled()

  const admin = adminClient()
  const { data: worn } = await admin.from('clothing_items').select('name, laundry_status, wear_count').eq('user_id', user.id).eq('laundry_status', 'worn')
  expect(worn?.map((i) => i.name).sort()).toEqual(['Black jeans', 'Steel watch', 'White sneakers', 'White tee'])

  // Duplicate, then delete the copy
  await page.getByRole('button', { name: 'Duplicate outfit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'White & black casual (copy)' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete outfit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/outfits$/)
  await expect(page.getByText('1 outfit', { exact: true })).toBeVisible()

  // Edit: swap the top without rebuilding
  await page.getByRole('link', { name: /White & black casual/ }).first().click()
  await page.getByRole('link', { name: 'Edit outfit' }).click()
  await page.getByRole('button', { name: 'Change White tee' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Blue oxford shirt' }).click()
  await page.getByLabel('Name').fill('Blue Friday')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Blue Friday' })).toBeVisible()

  const { data: rows } = await admin.from('outfit_items').select('clothing_item_id, item_role').eq('outfit_id', outfitId)
  expect(rows).toHaveLength(4)
  expect(rows?.find((r) => r.item_role === 'top')?.clothing_item_id).toBe(ids.get('Blue oxford shirt'))

  // Search finds outfits by their pieces
  await page.goto('/outfits')
  await page.getByRole('searchbox', { name: 'Search outfits' }).fill('oxford')
  await expect(page.getByText('1 outfit', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search outfits' }).fill('linen')
  await expect(page.getByText('No outfits match “linen”')).toBeVisible()

  // Delete
  await page.goto(`/outfits/${outfitId}`)
  await page.getByRole('button', { name: 'Delete outfit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No outfits yet')).toBeVisible()
})
