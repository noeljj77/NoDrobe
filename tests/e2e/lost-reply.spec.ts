import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/** The connection drops just after a save reached the server: only the reply is lost. */
let user: E2EUser
test.beforeAll(async () => {
  user = await createE2EUser('lost-reply')
})
test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('a piece saved just as the connection drops is there once, with its photo', async ({ page }) => {
  const admin = adminClient()
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'navy.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1f2a44') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Lucky shirt')

  // First try: the reply is lost, and the app can't look whether it was saved either
  let down = true
  await page.route('**/rest/v1/clothing_items*', async (route) => {
    if (!down) return route.fallback()
    if (route.request().method() === 'POST') await route.fetch()
    await route.abort()
  })
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page.getByText(/Couldn't save this item/)).toBeVisible()

  // Trying again doesn't add it twice
  down = false
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)
  const { data: items } = await admin.from('clothing_items').select('id, image_path, thumbnail_path').eq('user_id', user.id)
  expect(items).toHaveLength(1)
  for (const path of [items![0]!.image_path!, items![0]!.thumbnail_path!]) expect((await admin.storage.from('wardrobe').download(path)).data?.size).toBeGreaterThan(0)
  // The first try's files are gone: photo, thumbnail and the uncut original remain
  expect((await admin.storage.from('wardrobe').list(`${user.id}/items/${items![0]!.id}`)).data).toHaveLength(3)
})
