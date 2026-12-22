import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from './fixtures'

/**
 * Losing the connection on iPhone WebKit: browsing what's loaded, quick
 * changes queued and synced on reconnect, a conflict kept for review.
 */
let user: E2EUser
let ids: Map<string, string>

test.beforeAll(async () => {
  user = await createE2EUser('offline')
  ids = await seedItems(user, [
    { name: 'Linen shirt', section: 'tops', type: 'shirts', colour: 'white' },
    { name: 'Navy chinos', section: 'bottoms', type: 'chinos', colour: 'navy' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

const row = async (id: string) => (await adminClient().from('clothing_items').select('is_favourite, laundry_status, wear_count').eq('id', id).single()).data!

test('quick changes work offline and sync later; conflicts wait for a decision', async ({ page, context }) => {
  page.on('dialog', (d) => void d.accept())
  await signIn(page, user)
  const shirt = ids.get('Linen shirt')!
  const chinos = ids.get('Navy chinos')!

  // Open the edit screen once, so its code is loaded (the production app precaches every screen)
  await page.goto('/wardrobe')
  await page.getByRole('link', { name: /Navy chinos/ }).click()
  await page.getByRole('link', { name: 'Edit item' }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Navy chinos')
  await page.getByRole('button', { name: 'Cancel' }).click()
  // Home too: it loads ahead of time, but maybe not before this test goes offline
  await page.getByRole('link', { name: 'Home' }).click()
  await expect(page.getByRole('link', { name: /Statistics/ })).toBeVisible()
  await page.getByRole('link', { name: 'Wardrobe', exact: true }).click()
  await page.getByRole('link', { name: /Linen shirt/ }).click()
  await expect(page.getByRole('heading', { name: 'Linen shirt' })).toBeVisible()

  // Offline: what's loaded is still there
  await context.setOffline(true)
  const status = page.getByRole('status').filter({ hasText: /offline/i })
  await expect(status).toContainText("You're offline")

  await page.getByRole('button', { name: 'Add to favourites' }).click()
  await page.getByRole('button', { name: 'Wore it today' }).click()
  await expect(page.getByText(/syncs when you're back online/).first()).toBeVisible()
  await expect(status).toContainText('2 changes waiting to sync')

  // Browsing within the app still works, showing the change
  await page.getByRole('link', { name: 'Wardrobe' }).click()
  await page.getByRole('link', { name: /Navy chinos/ }).click()
  await page.locator('label', { hasText: /^Worn$/ }).click()
  await expect(status).toContainText('3 changes waiting to sync')

  // Bigger edits wait for a connection, keeping what was typed
  await page.getByRole('link', { name: 'Edit item' }).click()
  await expect(page.getByRole('button', { name: 'Connect to save' })).toBeDisabled()
  await page.getByLabel('Name').fill('Navy chinos (slim)')
  await page.getByRole('button', { name: 'Cancel' }).click()

  // The tabs load ahead of time; another screen never opened before says so instead of breaking
  await page.getByRole('link', { name: 'Home' }).click()
  await page.getByRole('link', { name: /Statistics/ }).click()
  await expect(page.getByRole('heading', { name: "This screen isn't on this phone yet." })).toBeVisible()
  await page.getByRole('button', { name: 'Go back' }).click()

  // Nothing reached the server yet
  expect(await row(shirt)).toMatchObject({ is_favourite: false, wear_count: 0 })

  // Meanwhile the chinos are changed on another device
  await adminClient().from('clothing_items').update({ laundry_status: 'in_laundry' }).eq('id', chinos)

  // Back online: changes sync, the conflict waits
  await context.setOffline(false)
  await expect.poll(async () => row(shirt)).toMatchObject({ is_favourite: true, laundry_status: 'worn', wear_count: 1 })
  const review = page.getByRole('link', { name: "1 change couldn't sync. Review" })
  await expect(review).toBeVisible()
  expect((await row(chinos)).laundry_status).toBe('in_laundry')

  // The same news may also show as a toast over the banner for a few seconds.
  await review.dispatchEvent('click')
  await expect(page.getByText('Navy chinos: Worn')).toBeVisible()
  await expect(page.getByText(/changed on another device to “In laundry”/)).toBeVisible()
  await page.getByRole('button', { name: "Keep this phone's" }).click()
  await expect(page.getByText('Everything is synced')).toBeVisible()
  expect((await row(chinos)).laundry_status).toBe('worn')
})
