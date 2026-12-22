import { expect, test } from '@playwright/test'
import { garmentPng } from '../e2e/png'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from '../e2e/fixtures'

let user: E2EUser

test.beforeAll(async () => {
  user = await createE2EUser('pwa')
  await seedItems(user, [
    { name: 'Linen shirt', section: 'tops', type: 'shirts', colour: 'white' },
    { name: 'Navy chinos', section: 'bottoms', type: 'chinos', colour: 'navy' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('the installed app opens offline with the saved wardrobe', async ({ page, context }) => {
  await signIn(page, user)
  // The service worker installs and takes control
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)

  await page.goto('/wardrobe')
  await expect(page.getByRole('link', { name: /Linen shirt/ })).toBeVisible()
  await page.goto('/calendar')
  await expect(page.getByRole('grid').first()).toBeVisible()
  // Give the saved copy a moment to be written (it's debounced)
  await page.waitForTimeout(2000)

  // No connection at all, and a full reload
  await context.setOffline(true)
  await page.goto('/wardrobe')
  await expect(page.getByRole('status').filter({ hasText: /offline/i })).toBeVisible()
  await expect(page.getByRole('link', { name: /Linen shirt/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Navy chinos/ })).toBeVisible()

  // Screens never opened are precached too
  await page.getByRole('link', { name: 'Outfits' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await expect(page.getByText("isn't on this phone yet")).toHaveCount(0)

  // A quick change offline, synced when back
  await page.getByRole('link', { name: 'Wardrobe' }).click()
  await page.getByRole('link', { name: /Linen shirt/ }).click()
  await page.getByRole('button', { name: 'Add to favourites' }).click()
  await expect(page.getByRole('status').filter({ hasText: /waiting to sync/ })).toBeVisible()
  await context.setOffline(false)
  await expect(page.getByRole('status').filter({ hasText: /waiting to sync/ })).toHaveCount(0)
})

test("the live site's security policy blocks nothing the app needs, background removal included", async ({ page }) => {
  const blocked: string[] = []
  page.on('console', (m) => /content.security.policy/i.test(m.text()) && blocked.push(m.text()))
  const response = await page.goto('/')
  expect(response!.headers()['content-security-policy']).toContain("script-src 'self'")
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'navy.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1f2a44') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByRole('img', { name: /^Front photo of/ })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Cut out' })).toBeChecked({ timeout: 60_000 })
  expect(blocked).toEqual([])
})
