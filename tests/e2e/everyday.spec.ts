import { expect, test } from '@playwright/test'
import { addMonths, format } from 'date-fns'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, openSheet, seedItems, seedOutfit, signIn, type E2EUser } from './fixtures'

/**
 * Everyday use on iPhone WebKit: wearing the planned outfit from Home, undoing a mistaken tap,
 * looking at another month, the Back button, forgiving search, and custom clothing types.
 */
let user: E2EUser
let ids: Map<string, string>
const today = format(new Date(), 'yyyy-MM-dd')

test.beforeAll(async () => {
  user = await createE2EUser('everyday')
  ids = await seedItems(user, [
    { name: 'White t-shirt', section: 'tops', type: 't-shirts', colour: 'white' },
    { name: 'Navy chinos', section: 'bottoms', type: 'chinos', colour: 'navy' },
    { name: 'Brown loafers', section: 'footwear', type: 'formal-shoes', colour: 'brown' },
  ])
  const outfit = await seedOutfit(user, 'Office Monday', [
    { id: ids.get('White t-shirt')!, role: 'top' },
    { id: ids.get('Navy chinos')!, role: 'bottom' },
    { id: ids.get('Brown loafers')!, role: 'footwear' },
  ])
  const { error } = await adminClient().from('outfit_calendar').insert({ user_id: user.id, outfit_id: outfit, scheduled_date: today, event_name: 'Team meeting' })
  if (error) throw error
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

const wears = async () => (await adminClient().from('wear_history').select('id').eq('user_id', user.id)).data?.length

test("wear today's plan from Home and take it back", async ({ page }) => {
  await signIn(page, user)
  const card = page.getByRole('region', { name: "Today's outfit" })
  await expect(card).toContainText('Office Monday')
  await expect(card).toContainText('Team meeting')

  await card.getByRole('button', { name: 'Wear today' }).click()
  await expect(card.getByRole('button', { name: 'Worn today' })).toBeDisabled()
  await expect.poll(wears).toBe(3)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(card.getByRole('button', { name: 'Wear today' })).toBeEnabled()
  await expect.poll(wears).toBe(0)

  // Browsing another month still shows today's plan below the calendar
  await page.goto('/calendar')
  await expect(page.getByRole('article', { name: 'Office Monday' })).toBeVisible()
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Next month' }).click()
  await expect(page.getByRole('heading', { name: format(addMonths(new Date(), 3), 'MMMM yyyy') })).toBeVisible()
  await expect(page.getByRole('article', { name: 'Office Monday' })).toBeVisible()
})

test('search forgives spelling, laundry can be undone, Back keeps your place', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/wardrobe')
  await page.getByRole('searchbox').fill('tshirt')
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible()
  await page.getByRole('link', { name: /White t-shirt/ }).click()
  await page.getByRole('button', { name: 'Back' }).click()
  await expect(page.getByRole('searchbox')).toHaveValue('tshirt')

  const status = async () => (await adminClient().from('clothing_items').select('laundry_status').eq('id', ids.get('Navy chinos')!).single()).data?.laundry_status
  await page.goto(`/wardrobe/${ids.get('Navy chinos')}`)
  await page.getByText('In laundry', { exact: true }).click()
  await expect.poll(status).toBe('in_laundry')
  await page.goto('/laundry')
  await page.getByRole('button', { name: /Navy chinos.*clean|^Clean/i }).first().click()
  await expect(page.getByText('Everything is clean')).toBeVisible()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('heading', { name: /In the laundry · 1/ })).toBeVisible()
  await expect.poll(status).toBe('in_laundry')
})

test('add, rename and delete a clothing type', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await signIn(page, user)
  await page.goto('/settings/types')
  await openSheet(page.getByRole('region', { name: 'Tops' }).getByRole('button', { name: 'Add type' }))
  await page.getByRole('dialog').getByRole('textbox').fill('Crop tops')
  await page.getByRole('dialog').getByRole('button', { name: 'Add type' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await openSheet(page.getByRole('button', { name: 'Rename Crop tops' }))
  await page.getByRole('dialog').getByRole('textbox').fill('Cropped tees')
  await page.getByRole('dialog').getByRole('button', { name: 'Save' }).click()
  await expect(page.getByRole('dialog')).toBeHidden()
  await page.getByRole('button', { name: 'Delete Cropped tees' }).click()
  await expect(page.getByText('Deleted “Cropped tees”')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Delete Cropped tees' })).toBeHidden()
})

test('a long wardrobe loads more as you scroll, and Back returns to the same place', async ({ page }) => {
  const collector = await createE2EUser('collector')
  try {
    await seedItems(
      collector,
      Array.from({ length: 130 }, (_, i) => ({ name: `Shirt ${String(i).padStart(3, '0')}`, section: 'tops', type: 'shirts', colour: 'white' })),
    )
    await signIn(page, collector)
    await page.goto('/wardrobe?sort=name')
    const cards = page.getByRole('link', { name: /^Shirt \d/ })
    await expect(page.getByText('130 pieces · Alphabetical')).toBeVisible()
    expect(await cards.count()).toBeLessThan(130)
    const last = page.getByRole('link', { name: /Shirt 129/ })
    await expect(async () => {
      await cards.last().scrollIntoViewIfNeeded()
      await expect(last).toBeInViewport({ timeout: 300 })
    }).toPass()

    await last.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Shirt 129' })).toBeVisible()
    await page.getByRole('button', { name: 'Back' }).click()
    await expect(last).toBeInViewport()
  } finally {
    await deleteE2EUser(collector)
  }
})
