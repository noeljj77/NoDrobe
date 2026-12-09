import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/**
 * The core wardrobe journey on an iPhone-sized WebKit browser:
 * sign in → add a photographed item → find it → wear it → edit it → delete it.
 */
test.describe.configure({ mode: 'serial' })

let user: E2EUser

test.beforeAll(async () => {
  user = await createE2EUser('wardrobe')
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('add, find, wear, edit and delete a piece of clothing', async ({ page }) => {
  await signIn(page, user)

  // Empty wardrobe invites the first photo
  await page.goto('/wardrobe')
  await expect(page.getByText('Your wardrobe is empty')).toBeVisible()
  await page.getByRole('link', { name: 'Add your first piece' }).click()
  await expect(page.getByRole('heading', { name: 'Start with a photo' })).toBeVisible()

  // Photo → crop
  await page.getByTestId('photo-library-input').setInputFiles({
    name: 'navy-shirt.png',
    mimeType: 'image/png',
    buffer: garmentPng(400, 500, '#1f2a44'),
  })
  await expect(page.getByRole('dialog', { name: 'Crop photo' })).toBeVisible()
  await page.getByRole('button', { name: 'Use photo' }).click()

  // Details: colour comes from the photo, name from colour + type
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await expect(page.getByRole('radio', { name: 'Navy' })).toBeChecked()
  await expect(page.getByLabel('Name')).toHaveValue('Navy shirt')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()

  // Back in the grid
  await expect(page).toHaveURL(/\/wardrobe$/)
  const card = page.getByRole('link', { name: /Navy shirt/ })
  await expect(card).toBeVisible()
  await expect(card.getByRole('img', { name: 'Navy shirt' })).toBeVisible()

  // Search
  const search = page.getByRole('searchbox', { name: 'Search your wardrobe' })
  await search.fill('navy')
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible()
  await search.fill('linen')
  await expect(page.getByText('Nothing matches “linen”')).toBeVisible()
  await page.getByRole('button', { name: 'Clear search', exact: true }).click()

  // Detail: log a wear
  await card.click()
  await expect(page.getByRole('heading', { level: 1, name: 'Navy shirt' })).toBeVisible()
  const itemId = page.url().split('/').pop()!
  await page.getByRole('button', { name: 'Wore it today' }).click()
  await expect(page.getByRole('button', { name: 'Worn today' })).toBeDisabled()
  await expect(page.getByRole('radio', { name: 'Worn' })).toBeChecked()

  // Edit
  await page.getByRole('link', { name: 'Edit item' }).click()
  await page.getByLabel('Name').fill('Navy boxy shirt')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Navy boxy shirt' })).toBeVisible()

  // Photos exist in private storage before deleting...
  const admin = adminClient()
  const before = await admin.storage.from('wardrobe').list(`${user.id}/items/${itemId}`)
  expect(before.data).toHaveLength(2)

  // Delete
  await page.getByRole('button', { name: 'Delete item' }).click()
  const dialog = page.getByRole('dialog', { name: 'Delete Navy boxy shirt?' })
  await dialog.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)
  await expect(page.getByText('Your wardrobe is empty')).toBeVisible()

  // ...and are removed with the item.
  const after = await admin.storage.from('wardrobe').list(`${user.id}/items/${itemId}`)
  expect(after.data).toHaveLength(0)
})
