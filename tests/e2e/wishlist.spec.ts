import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/**
 * Wishlist to wardrobe, and the wardrobe statistics, on iPhone WebKit.
 */
let user: E2EUser

test.beforeAll(async () => {
  user = await createE2EUser('wishlist')
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('save a wish with a photo, buy it, move it into the wardrobe, see it counted', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await signIn(page, user)
  const admin = adminClient()

  // Empty wishlist invites the first entry
  await page.goto('/wishlist')
  await expect(page.getByRole('heading', { name: 'Nothing on your wishlist' })).toBeVisible()
  await page.getByRole('link', { name: 'Add to wishlist' }).first().click()

  // Photo (a shop screenshot), then details
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'shirt.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#f7f5ef', '#c9c2b4') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await page.getByLabel('Name').fill('White linen shirt')
  await page.getByLabel('Link').fill('not a link')
  await page.getByLabel(/^Price/).fill('2,990')
  await page.getByRole('button', { name: 'Add to wishlist' }).click()
  await expect(page.getByText('Enter a web link')).toBeVisible()
  await page.getByLabel('Link').fill('example.com/white-linen-shirt')
  await page.locator('label', { hasText: /^High$/ }).click()
  await page.getByRole('radio', { name: 'Tops' }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Brand').fill('Zara')
  await page.getByRole('button', { name: 'Add to wishlist' }).click()

  // In the list with its price and priority
  await expect(page).toHaveURL(/\/wishlist$/)
  await expect(page.getByText('1 wanted · about ₹2,990')).toBeVisible()
  const card = page.getByRole('link', { name: /White linen shirt/ })
  await expect(card).toContainText('High priority')
  await expect(card).toContainText('₹2,990 · Zara')
  const { data: saved } = await admin.from('wishlist_items').select('*').eq('user_id', user.id).single()
  expect(saved).toMatchObject({ product_url: 'https://example.com/white-linen-shirt', estimated_price: 2990, priority: 'high' })
  expect(saved!.thumbnail_path).toMatch(new RegExp(`^${user.id}/wishlist/${saved!.id}/`))

  // Edit the price
  await card.click()
  await expect(page.getByRole('link', { name: 'Open example.com' })).toHaveAttribute('href', 'https://example.com/white-linen-shirt')
  await page.getByRole('link', { name: 'Edit wishlist item' }).click()
  await page.getByLabel(/^Price/).fill('2490')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('About ₹2,490 · Zara')).toBeVisible()

  // Bought → into the wardrobe, reusing the wishlist photo
  await page.getByRole('button', { name: 'Mark as bought' }).click()
  await page.getByRole('link', { name: 'Add to my wardrobe' }).click()
  await page.getByRole('button', { name: 'Use the wishlist photo' }).click()
  await expect(page.getByLabel('Name')).toHaveValue('White linen shirt')
  await expect(page.getByRole('radio', { name: 'Shirts', exact: true })).toHaveAttribute('aria-checked', 'true')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page.getByRole('heading', { name: 'White linen shirt' })).toBeVisible()
  await expect(page).toHaveURL(/\/wardrobe\/[0-9a-f-]{36}$/)

  const { data: item } = await admin.from('clothing_items').select('*').eq('user_id', user.id).single()
  expect(item).toMatchObject({ brand: 'Zara', purchase_price: 2490 })
  expect(item!.image_path).toMatch(new RegExp(`^${user.id}/items/${item!.id}/`))
  const { data: entry } = await admin.from('wishlist_items').select('purchase_status, converted_item_id').eq('user_id', user.id).single()
  expect(entry).toEqual({ purchase_status: 'purchased', converted_item_id: item!.id })

  // The Bought tab links to it
  await page.goto('/wishlist?show=bought')
  await expect(page.getByRole('link', { name: /White linen shirt/ })).toContainText('In wardrobe')
  await page.getByRole('link', { name: /White linen shirt/ }).click()
  await expect(page.getByRole('link', { name: 'View in wardrobe' })).toHaveAttribute('href', `/wardrobe/${item!.id}`)

  // Wardrobe statistics count it
  await page.goto('/statistics')
  const tiles = page.locator('dl').first()
  await expect(tiles).toContainText('Pieces1')
  await expect(tiles).toContainText('₹2,490')
  await expect(page.getByRole('list', { name: 'Pieces per category' })).toContainText('Tops1 · 100%')
  await expect(page.getByRole('table', { name: 'Brands by number of pieces' })).toContainText('Zara')

  // Remove the entry; the piece stays
  await page.goto('/wishlist?show=bought')
  await page.getByRole('link', { name: /White linen shirt/ }).click()
  await page.getByRole('button', { name: 'Remove from wishlist' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Nothing on your wishlist' })).toBeVisible()
  const { count } = await admin.from('clothing_items').select('*', { count: 'exact', head: true }).eq('user_id', user.id)
  expect(count).toBe(1)
})
