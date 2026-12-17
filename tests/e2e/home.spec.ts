import { expect, test } from '@playwright/test'
import { addDays, format } from 'date-fns'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from './fixtures'

let user: E2EUser
let ids: Map<string, string>
const daysAgo = (n: number) => format(addDays(new Date(), -n), 'yyyy-MM-dd')

test.beforeAll(async () => {
  user = await createE2EUser('home')
  ids = await seedItems(user, [
    { name: 'Wool coat', section: 'outerwear', type: 'coats' },
    { name: 'Silk scarf', section: 'accessories', type: 'belts' },
    { name: 'Daily tee', section: 'tops', type: 't-shirts' },
  ])
  const admin = adminClient()
  await admin.from('clothing_items').update({ last_worn_on: daysAgo(120), created_at: `${daysAgo(300)}T10:00:00Z` }).eq('id', ids.get('Wool coat')!)
  await admin.from('clothing_items').update({ created_at: `${daysAgo(70)}T10:00:00Z` }).eq('id', ids.get('Silk scarf')!)
  await admin.from('clothing_items').update({ last_worn_on: daysAgo(2), created_at: `${daysAgo(300)}T10:00:00Z` }).eq('id', ids.get('Daily tee')!)
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('pieces not worn lately show on Home and in their own list', async ({ page }) => {
  await signIn(page, user)
  const strip = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Not worn lately' }) })
  await expect(strip.getByRole('listitem')).toHaveText([/Wool coat\s*4 months/, /Silk scarf\s*2 months/], { useInnerText: true })

  await strip.getByRole('link', { name: 'See all' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Not worn lately' })).toBeVisible()
  await expect(page.getByText('Not worn for 4 months')).toBeVisible()
  await expect(page.getByText('Never worn · added 2 months ago')).toBeVisible()
  await expect(page.getByText('Daily tee')).toHaveCount(0)

  // 90 days: only the coat
  await page.getByText('90 days', { exact: true }).click()
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible()
  await expect(page.getByText('Silk scarf')).toHaveCount(0)
  await page.getByText('30 days', { exact: true }).click()
  await expect(page.getByText('2 pieces', { exact: true })).toBeVisible()
})

test('a gentle reminder to back up, which waits a week when put off', async ({ page }) => {
  // Never backed up, and the wardrobe is months old
  await signIn(page, user)
  const banner = page.getByRole('status').filter({ hasText: 'back it up' })
  await expect(banner).toHaveText('Keep a copy of your wardrobe: back it up.')
  await banner.getByRole('button', { name: 'Remind me next week' }).click()
  await expect(banner).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Not worn lately' })).toBeVisible()
  await expect(banner).toHaveCount(0)
})

test('the reminder says when the last backup was, and goes once backed up', async ({ page }) => {
  const admin = adminClient()
  const at = new Date(Date.now() - 40 * 86_400_000).toISOString()
  await admin.from('application_settings').insert({ user_id: user.id, setting_key: 'backup.last', setting_value: { at } })
  await signIn(page, user)
  const banner = page.getByRole('status').filter({ hasText: 'Last backup' })
  await expect(banner).toHaveText('Last backup 5 weeks ago. Back up now.')
  await banner.getByRole('link').click()
  await expect(page).toHaveURL(/\/settings\/data$/)
  await expect(page.getByText(/Last backup: \d+ \w{3}\./)).toBeVisible()
})
