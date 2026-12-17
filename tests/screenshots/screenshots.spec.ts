import { readFileSync } from 'node:fs'
import { basename } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { addDays, format } from 'date-fns'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from '../e2e/fixtures'

const OUT = 'docs/screenshots'
const backup = process.env.BACKUP
let user: E2EUser | undefined

test.afterAll(async () => {
  if (!process.env.KEEP) await deleteE2EUser(user)
})

async function settle(page: Page) {
  await page.waitForLoadState('networkidle').catch(() => {})
  // Photos on screen have loaded (give up waiting after a while: a missing photo shouldn't stop the run)
  await expect
    .poll(() => page.evaluate(`[...document.images].filter((i) => i.getBoundingClientRect().top < innerHeight).every((i) => i.complete)`), { timeout: 15_000 })
    .toBe(true)
    .catch(() => {})
  await page.waitForTimeout(700)
}

async function shot(page: Page, name: string, url?: string) {
  if (url) await page.goto(url)
  await settle(page)
  await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 88 })
}

test('README screenshots', async ({ page }) => {
  test.skip(!backup, 'Set BACKUP to a NoDrobe backup .zip (with photos)')
  user = await createE2EUser('screens')
  await signIn(page, user)
  await adminClient().from('profiles').update({ display_name: process.env.NAME ?? 'Alex' }).eq('id', user.id)

  // Restore the wardrobe
  await page.goto('/settings/data')
  await page.getByLabel('Choose a backup file').setInputFiles({ name: basename(backup!), mimeType: 'application/zip', buffer: readFileSync(backup!) })
  await page.getByRole('dialog', { name: 'Restore this backup?' }).getByRole('button', { name: 'Restore', exact: true }).click()
  await expect(page.getByText(/Backup restored/)).toBeVisible({ timeout: 12 * 60_000 })

  // No backup nudge, and a trip to show
  const from = format(addDays(new Date(), 7), 'yyyy-MM-dd')
  await page.evaluate(`(() => {
    localStorage.setItem('nodrobe.backup.snoozed', String(Date.now() + 864e5))
    localStorage.setItem('nodrobe.trip', JSON.stringify({ userId: '${user.id}', from: '${from}', to: '${format(addDays(new Date(), 10), 'yyyy-MM-dd')}', occasion: 'casual', weather: '', dayOccasions: {}, seed: 7, rerolls: {}, packed: [] }))
  })()`)

  const { data: items } = await adminClient().from('clothing_items').select('id').eq('user_id', user.id).not('image_path', 'is', null).order('wear_count', { ascending: false }).limit(1)
  const { data: outfits } = await adminClient().from('outfits').select('id').eq('user_id', user.id).order('is_favourite', { ascending: false }).order('rating', { ascending: false, nullsFirst: false }).limit(1)

  await shot(page, 'light-home', '/')
  await shot(page, 'light-wardrobe', '/wardrobe')
  if (items?.[0]) await shot(page, 'light-item', `/wardrobe/${items[0].id}`)
  if (outfits?.[0]) await shot(page, 'light-outfit', `/outfits/${outfits[0].id}`)
  await shot(page, 'light-discover', '/discover')
  await shot(page, 'light-calendar', '/calendar')
  await shot(page, 'light-trip', '/trip')
  await shot(page, 'light-statistics', '/statistics')

  await page.emulateMedia({ colorScheme: 'dark' })
  await shot(page, 'dark-home', '/')
  await shot(page, 'dark-wardrobe', '/wardrobe')
  if (outfits?.[0]) await shot(page, 'dark-outfit', `/outfits/${outfits[0].id}`)
  await shot(page, 'dark-discover', '/discover')
})
