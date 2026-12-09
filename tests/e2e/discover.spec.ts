import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from './fixtures'

/**
 * Discover on iPhone WebKit: today's outfit from Home, generate by occasion,
 * explanation, swap shoes, save, wear, and the laundry shortfall with a
 * partial outfit.
 */
let user: E2EUser
let ids: Map<string, string>

test.beforeAll(async () => {
  user = await createE2EUser('discover')
  ids = await seedItems(user, [
    { name: 'White tee', section: 'tops', type: 't-shirts', colour: 'white' },
    { name: 'Blue oxford shirt', section: 'tops', type: 'shirts', colour: 'blue' },
    { name: 'Black jeans', section: 'bottoms', type: 'jeans', colour: 'black' },
    { name: 'Beige chinos', section: 'bottoms', type: 'chinos', colour: 'beige' },
    { name: 'White sneakers', section: 'footwear', type: 'sneakers', colour: 'white' },
    { name: 'Brown derbies', section: 'footwear', type: 'formal-shoes', colour: 'brown' },
    { name: 'Steel watch', section: 'accessories', type: 'watches', colour: 'grey' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('discover, swap, save, wear and handle the laundry', async ({ page }) => {
  await signIn(page, user)

  // Home → today's outfit opens in Discover
  const today = page.getByRole('region', { name: "Today's outfit" }).getByRole('button')
  await expect(today).toContainText(' + ')
  await today.click()
  await expect(page).toHaveURL(/\/discover$/)
  const card = page.getByRole('article', { name: 'Suggested outfit' })
  await expect(card).toContainText('% match')

  // Generate for an occasion
  await page.getByRole('button', { name: 'Occasion', exact: true }).click()
  await page.getByRole('group', { name: 'Occasion' }).getByRole('button', { name: 'Smart casual' }).click()
  await expect(page).toHaveURL(/mode=occasion&occasion=smart-casual/)
  await page.getByRole('button', { name: 'Regenerate' }).click()
  await expect(card.getByRole('heading', { level: 2 })).toContainText(' + ')
  await expect(card).toContainText('Suggested because')

  await card.getByRole('button', { name: 'Why this outfit?' }).click()
  const why = page.getByRole('dialog', { name: 'Why this outfit?' })
  await expect(why).toContainText('Score')
  await why.getByRole('button', { name: /close/i }).click()

  // Swap the shoes only
  const shoes = card.getByRole('listitem').filter({ hasText: 'Footwear' })
  const top = card.getByRole('listitem').filter({ hasText: /^Top/ })
  const shoesBefore = (await shoes.textContent())!
  const topBefore = (await top.textContent())!
  await page.getByRole('group', { name: 'Swap a piece' }).getByRole('button', { name: 'Shoes' }).click()
  await expect(shoes).not.toHaveText(shoesBefore)
  await expect(top).toHaveText(topBefore)

  // Save, then wear
  await page.getByRole('button', { name: 'Save to My Outfits' }).click()
  const sheet = page.getByRole('dialog', { name: 'Save to My Outfits' })
  await sheet.getByLabel('Name').fill('Discover pick')
  await sheet.getByRole('button', { name: 'Save outfit' }).click()
  await expect(page.getByRole('link', { name: 'Saved as Discover pick' })).toBeVisible()
  await page.getByRole('button', { name: 'Wear this today' }).click()
  await expect(page.getByRole('button', { name: 'Worn today' })).toBeDisabled()

  const admin = adminClient()
  const { data: outfit } = await admin.from('outfits').select('id, occasion').eq('user_id', user.id).eq('name', 'Discover pick').single()
  expect(outfit?.occasion).toBe('smart-casual')
  const { data: history } = await admin.from('recommendation_history').select('saved_outfit_id').eq('user_id', user.id)
  expect(history!.length).toBeGreaterThanOrEqual(2)
  expect(history!.some((h) => h.saved_outfit_id === outfit!.id)).toBe(true)

  // All bottoms in the laundry → explained, then a partial outfit on request
  await admin.from('clothing_items').update({ laundry_status: 'in_laundry' }).in('id', [ids.get('Black jeans')!, ids.get('Beige chinos')!])
  await page.reload()
  await page.getByRole('button', { name: 'Regenerate' }).click()
  await expect(page.getByRole('alert')).toContainText('All your bottoms are in the laundry.')
  await page.getByRole('alert').getByRole('button', { name: 'Allow partial outfits' }).click()
  await page.getByRole('button', { name: 'Generate outfit' }).click()
  await expect(card).toContainText('Partial outfit: no bottoms available.')
})
