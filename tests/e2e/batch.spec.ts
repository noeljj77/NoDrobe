import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { garmentPng } from './png'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from './fixtures'

let user: E2EUser

test.beforeAll(async () => {
  user = await createE2EUser('batch')
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('add several pieces at once: backgrounds come off while each is added in turn', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByRole('link', { name: 'Add several at once' }).click()
  await expect(page).toHaveURL(/\/wardrobe\/batch$/)

  await page.getByTestId('batch-input').setInputFiles([
    { name: 'a.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1f2a44') },
    { name: 'b.png', mimeType: 'image/png', buffer: garmentPng(500, 400, '#b3262e') },
    { name: 'c.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#2e7d32') },
  ])
  const tiles = page.getByTestId('batch-tile')
  await expect(tiles).toHaveCount(3)
  // Every background is removed in turn
  await expect(page.locator('[data-testid="batch-tile"][data-state="ready"]')).toHaveCount(3)

  // Taking one out
  await page.getByRole('button', { name: 'Take this photo out' }).nth(2).click()
  await expect(tiles).toHaveCount(2)

  // Leaving and coming back keeps them (also on Wardrobe)
  await page.getByRole('button', { name: 'Done' }).click()
  await page.goto('/wardrobe')
  await page.getByRole('link', { name: '2 photos waiting to be added' }).click()
  await expect(tiles).toHaveCount(2)

  // The first one: its cut-out and colour are ready; pick the type
  await page.getByRole('button', { name: 'Add details' }).click()
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Cut out' })).toBeChecked()
  await expect(page.getByRole('radio', { name: 'Navy' })).toBeChecked()
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Navy shirt')

  // Back to the list without saving: it waits as it was left
  await page.getByRole('button', { name: 'All photos' }).click()
  await expect(tiles).toHaveCount(2)
  await tiles.first().click()
  await expect(page.getByLabel('Name')).toHaveValue('Navy shirt')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()

  // Straight on to the next one
  await expect(page.getByText('Navy shirt added')).toBeVisible()
  await expect(page.getByRole('radio', { name: 'Red' })).toBeChecked()
  await page.getByRole('radio', { name: 'Bottoms', exact: true }).click()
  await page.getByRole('radio', { name: 'Jeans', exact: true }).click()
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()

  // All done: back in the wardrobe, nothing waiting
  await expect(page).toHaveURL(/\/wardrobe$/)
  await expect(page.getByRole('link', { name: /waiting to be added/ })).toHaveCount(0)
  const { data } = await adminClient().from('clothing_items').select('name').eq('user_id', user.id).order('name')
  expect(data!.map((r) => r.name)).toEqual(['Navy shirt', 'Red jeans'])
})
