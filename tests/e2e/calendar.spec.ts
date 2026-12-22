import { expect, test } from '@playwright/test'
import { addDays, format } from 'date-fns'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, openSheet, seedItems, seedOutfit, signIn, type E2EUser } from './fixtures'

/**
 * Calendar, wear history, laundry and statistics on iPhone WebKit.
 */
let user: E2EUser
let outfitId: string

const today = format(new Date(), 'yyyy-MM-dd')
const tomorrow = format(addDays(new Date(), 1), 'yyyy-MM-dd')

test.beforeAll(async () => {
  user = await createE2EUser('calendar')
  const ids = await seedItems(user, [
    { name: 'Linen shirt', section: 'tops', type: 'shirts', colour: 'white' },
    { name: 'Navy chinos', section: 'bottoms', type: 'chinos', colour: 'navy' },
    { name: 'Brown loafers', section: 'footwear', type: 'formal-shoes', colour: 'brown' },
  ])
  outfitId = await seedOutfit(user, 'Dinner look', [
    { id: ids.get('Linen shirt')!, role: 'top' },
    { id: ids.get('Navy chinos')!, role: 'bottom' },
    { id: ids.get('Brown loafers')!, role: 'footwear' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('plan, block duplicates, wear, statistics, laundry and history', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await signIn(page, user)
  const admin = adminClient()

  // Plan tomorrow
  await page.goto(`/calendar?date=${tomorrow}`)
  await page.getByRole('link', { name: 'Plan an outfit' }).last().click()
  await expect(page.getByLabel('Date')).toHaveValue(tomorrow)
  await page.getByRole('button', { name: 'Choose outfit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Dinner look/ }).click()
  await page.getByLabel('Event').fill('Birthday dinner')
  await page.getByRole('group', { name: 'Occasion' }).getByRole('button', { name: 'Date', exact: true }).click()
  await page.getByRole('button', { name: 'Save plan' }).click()

  const plan = page.getByRole('article', { name: 'Dinner look' })
  await expect(plan).toContainText('Birthday dinner · Date')
  await expect(page.getByRole('gridcell', { name: /outfit planned/ })).toHaveCount(1)

  // The same outfit on the same day is blocked
  await plan.getByRole('link', { name: 'Plan again' }).click()
  await page.getByLabel('Date').fill(tomorrow)
  await expect(page.getByRole('alert')).toContainText('already planned tomorrow')
  await expect(page.getByRole('button', { name: 'Save plan' })).toBeDisabled()
  await page.getByRole('button', { name: 'Cancel' }).click()

  // Home and list view show it
  await page.goto('/')
  await expect(page.getByRole('region', { name: 'Coming up' })).toContainText('Tomorrow')
  await page.goto('/calendar?view=list')
  await expect(page.locator('section[aria-labelledby="upcoming-plans"]')).toContainText('Dinner look')

  // Edit
  await page.goto(`/calendar?date=${tomorrow}`)
  // (tapping again if the tap fell in the moment the scroll position is restored, see openSheet)
  await expect(async () => {
    const edit = page.getByRole('article', { name: 'Dinner look' }).getByRole('link', { name: 'Edit' })
    if (!page.url().endsWith('/edit')) await edit.click({ timeout: 2000 })
    await expect(page).toHaveURL(/\/edit$/, { timeout: 2000 })
  }).toPass({ timeout: 15000 })
  await page.getByLabel('Event').fill('Anniversary dinner')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('article', { name: 'Dinner look' })).toContainText('Anniversary dinner')

  // Log it worn today from the calendar
  await page.goto('/calendar')
  await openSheet(page.getByRole('button', { name: 'Log an outfit worn today' }))
  await page.getByRole('dialog').getByRole('button', { name: /Dinner look/ }).click()
  await expect(page.getByRole('heading', { name: 'Worn today' })).toBeVisible()
  // Shown straight away, saved by the sync queue a moment later
  const wears = async () => (await admin.from('wear_history').select('outfit_id, worn_on').eq('user_id', user.id)).data ?? []
  await expect.poll(async () => (await wears()).length).toBe(3)
  const wear = await wears()
  expect(wear.every((w) => w.outfit_id === outfitId && w.worn_on === today)).toBe(true)

  // Statistics count it
  await page.goto('/statistics?tab=wearing')
  await expect(page.locator('dl').first()).toContainText('Days logged1')
  await expect(page.locator('section').filter({ has: page.getByRole('heading', { name: 'Most worn', exact: true }) })).toContainText('Linen shirt')

  // Laundry: worn → laundry → washed
  await page.goto('/laundry')
  await page.getByRole('button', { name: 'All to laundry' }).click()
  await expect(page.getByRole('heading', { name: /In the laundry · 3/ })).toBeVisible()
  await page.getByRole('button', { name: 'All washed' }).click()
  await expect(page.getByText('Everything is clean')).toBeVisible()

  // Remove today's wear again
  await page.goto('/calendar')
  await openSheet(page.getByRole('button', { name: 'Remove Dinner look from this day' }))
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Worn today' })).toBeHidden()
  await expect.poll(async () => (await wears()).length).toBe(0)

  // Remove the plan
  await page.goto(`/calendar?date=${tomorrow}`)
  await openSheet(page.getByRole('button', { name: 'Remove plan: Dinner look' }))
  await page.getByRole('dialog').getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByText('Nothing planned yet.')).toBeVisible()
})

test('the calendar moves on to the new day at midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(`${today}T23:58:00`) })
  await signIn(page, user)
  await page.goto('/calendar')
  const marked = page.locator('[aria-current="date"]')
  await expect(marked).toContainText(String(Number(today.slice(8))))
  await page.clock.runFor(3 * 60_000)
  await expect(marked).toContainText(String(Number(tomorrow.slice(8))))
})
