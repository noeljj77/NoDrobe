import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, openSheet, seedItems, signIn, type E2EUser } from './fixtures'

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

  // The new outfit is already dressed: swipe each row to what you want
  const row = (slot: string) => page.getByRole('group', { name: slot, exact: true })
  const worn = (slot: string, piece: string) => row(slot).getByRole('button', { name: `${piece}, browse all` })
  type Scroller = { scrollTo: (to: { left: number; behavior: 'smooth' }) => void; offsetWidth: number }
  const swipeTo = async (slot: string, piece: string) => {
    if (await worn(slot, piece).count()) return
    await row(slot)
      .getByRole('button', { name: `Choose ${piece}` })
      .evaluate((card: unknown) => {
        const { offsetLeft, offsetWidth, parentElement } = card as { offsetLeft: number; offsetWidth: number; parentElement: Scroller }
        parentElement.scrollTo({ left: offsetLeft - (parentElement.offsetWidth - offsetWidth) / 2, behavior: 'smooth' })
      })
    await expect(worn(slot, piece)).toBeVisible()
  }
  await swipeTo('Top', 'Blue oxford shirt')
  await swipeTo('Top', 'White tee')
  await expect(worn('Bottom', 'Black jeans')).toBeVisible()
  await expect(worn('Footwear', 'White sneakers')).toBeVisible()

  // Shuffle changes the top, unless it's kept
  await page.getByRole('button', { name: 'Shuffle' }).click()
  await expect(worn('Top', 'Blue oxford shirt')).toBeVisible()
  await page.getByRole('button', { name: 'Keep Blue oxford shirt when shuffling' }).click()
  await expect(page.getByRole('button', { name: 'Shuffle' })).toBeDisabled()
  await page.getByRole('button', { name: 'Keep Blue oxford shirt when shuffling' }).click()

  // Browse all from the piece itself; rows can be taken out and put back
  await worn('Top', 'Blue oxford shirt').click()
  await page.getByRole('dialog').getByRole('button', { name: 'White tee' }).click()
  await expect(worn('Top', 'White tee')).toBeVisible()
  const add = page.getByRole('group', { name: 'Add to the outfit' })
  await page.getByRole('button', { name: 'Remove White sneakers' }).click()
  await expect(row('Footwear')).toHaveCount(0)
  await add.getByRole('button', { name: 'Footwear' }).click()
  await expect(worn('Footwear', 'White sneakers')).toBeVisible()
  await add.getByRole('button', { name: 'Accessory' }).click()
  await expect(worn('Accessory', 'Steel watch')).toBeVisible()

  // Name is suggested from colours + occasion
  await page.getByLabel('Occasion').selectOption({ label: 'Casual' })
  await expect(page.getByLabel('Name')).toHaveValue('White & black casual')
  await page.getByRole('radio', { name: '4 stars' }).check({ force: true })
  await page.getByRole('button', { name: 'Save outfit' }).click()

  // Detail
  await expect(page.getByRole('heading', { level: 1, name: 'White & black casual' })).toBeVisible()
  const outfitId = page.url().split('/').pop()!
  await page.getByRole('button', { name: 'Wear this today' }).click()
  await expect(page.getByRole('button', { name: 'Worn today' })).toBeDisabled()

  const admin = adminClient()
  const { data: wornItems } = await admin.from('clothing_items').select('name, laundry_status, wear_count').eq('user_id', user.id).eq('laundry_status', 'worn')
  expect(wornItems?.map((i) => i.name).sort()).toEqual(['Black jeans', 'Steel watch', 'White sneakers', 'White tee'])

  // Duplicate, then delete the copy
  await page.getByRole('button', { name: 'Duplicate outfit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'White & black casual (copy)' })).toBeVisible()
  await page.getByRole('button', { name: 'Delete outfit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  // Back to where the copy was made from
  await expect(page).toHaveURL(new RegExp(`/outfits/${outfitId}$`))
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByText('1 outfit', { exact: true })).toBeVisible()

  // Edit: swap the top without rebuilding
  await page.getByRole('link', { name: /White & black casual/ }).first().click()
  await page.getByRole('link', { name: 'Edit outfit' }).click()
  await swipeTo('Top', 'Blue oxford shirt')
  await page.getByLabel('Name').fill('Blue Friday')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Blue Friday' })).toBeVisible()

  const { data: rows } = await admin.from('outfit_items').select('clothing_item_id, item_role').eq('outfit_id', outfitId)
  expect(rows).toHaveLength(4)
  expect(rows?.find((r) => r.item_role === 'top')?.clothing_item_id).toBe(ids.get('Blue oxford shirt'))

  // A new outfit starts with the rows used last time (here: with an accessory)
  await page.goto('/outfits/new')
  await expect(worn('Accessory', 'Steel watch')).toBeVisible()

  // Search finds outfits by their pieces
  await page.goto('/outfits')
  await page.getByRole('searchbox', { name: 'Search outfits' }).fill('oxford')
  await expect(page.getByText('1 outfit', { exact: true })).toBeVisible()
  await page.getByRole('searchbox', { name: 'Search outfits' }).fill('linen')
  await expect(page.getByText('No outfits match “linen”')).toBeVisible()

  // Delete
  await page.goto(`/outfits/${outfitId}`)
  await openSheet(page.getByRole('button', { name: 'Delete outfit' }))
  await page.getByRole('dialog').getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page.getByText('No outfits yet')).toBeVisible()
})
