import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, seedItems, seedOutfit, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/** Awkward input, double taps and repeated actions: nothing is lost, doubled or claimed wrongly. */
test.setTimeout(45_000)
test.describe.configure({ mode: 'parallel' }) // each has its own account

let user: E2EUser
let ids: Map<string, string>

test.beforeEach(async ({ page }) => {
  user = await createE2EUser('rough')
  ids = await seedItems(user, [
    { name: 'White tee', section: 'tops', type: 't-shirts', colour: 'white' },
    { name: 'Blue shirt', section: 'tops', type: 'shirts', colour: 'blue' },
    { name: 'Black jeans', section: 'bottoms', type: 'jeans', colour: 'black' },
    { name: 'White sneakers', section: 'footwear', type: 'sneakers', colour: 'white' },
  ])
  await signIn(page, user)
})
test.afterEach(async () => {
  await deleteE2EUser(user)
})

const office = () =>
  seedOutfit(user, 'Office', [
    { id: ids.get('White tee')!, role: 'top' },
    { id: ids.get('Black jeans')!, role: 'bottom' },
  ])

test('a decimal comma is not a hundred times more, and a long link stays on the page', async ({ page }) => {
  await page.goto('/wishlist/new')
  await page.getByLabel('Name').fill('Overshirt')
  await page.getByLabel(/^Price/).fill('1499,50')
  await page.getByLabel('Notes').fill('Also: https://www.example.com/item?id=8f3b480df56944dea3ba7d18488bcafe8f3b480df56944dea3ba7d18488bcafe')
  await page.getByRole('button', { name: 'Add to wishlist' }).click()
  await page.getByRole('link', { name: /Overshirt/ }).click()
  await expect(page.getByText(/About ₹1,499\.5/)).toBeVisible()
  expect(await page.evaluate('document.documentElement.scrollWidth - innerWidth')).toBeLessThanOrEqual(0)
})

test('a tag that is too long is pointed out, not cut', async ({ page }) => {
  await page.goto('/outfits/new')
  await page.getByLabel('Name').fill('Goa')
  await page.getByText('Tags and notes').click()
  await page.getByLabel('Tags').fill('Goa beach holiday 2027 🌴🌊')
  await page.getByLabel('Tags').press('Enter')
  await expect(page.getByRole('alert')).toContainText('up to 24 characters')
  await page.getByRole('button', { name: 'Save outfit' }).click()
  await expect(page).toHaveURL(/outfits\/new/)
  await page.getByRole('button', { name: /^Shorten tag/ }).click()
  await page.getByLabel('Tags').fill('Goa 🌴🌊')
  await page.getByRole('button', { name: 'Save outfit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Goa' })).toBeVisible()
  await expect(page.getByText('Goa 🌴🌊')).toBeVisible()
})

test('an outfit whose pieces were all worn today is not claimed as logged', async ({ page }) => {
  const outfit = await office()
  await adminClient().from('wear_history').insert(['White tee', 'Black jeans'].map((n) => ({ user_id: user.id, clothing_item_id: ids.get(n)!, worn_on: new Date().toLocaleDateString('en-CA') })))
  await page.goto(`/outfits/${outfit}`)
  await page.getByRole('button', { name: 'Wear this today' }).click()
  await expect(page.getByText('Already worn today')).toBeVisible()
  await expect(page.getByText('Logged as worn today')).toHaveCount(0)
})

test('undo works after the same wear was taken out in the calendar', async ({ page }) => {
  await office()
  await page.reload()
  const tab = (name: string) => page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name })
  // Each piece's own screen has been open, so it holds its own copy
  for (const piece of ['White tee', 'Black jeans']) {
    await tab('Wardrobe').click()
    await page.getByRole('link', { name: new RegExp(piece) }).first().click()
    await expect(page.getByRole('heading', { level: 1, name: piece })).toBeVisible()
  }
  const wear = async () => {
    await tab('Outfits').click()
    await expect(page).toHaveURL(/\/outfits$/)
    await page.getByRole('link', { name: /Office/ }).first().click()
    await page.getByRole('button', { name: 'Wear this today' }).click()
    await expect(page.getByRole('button', { name: 'Worn today' })).toBeVisible()
  }
  const worn = async () => (await adminClient().from('wear_history').select('id').eq('user_id', user.id)).data?.length
  await wear()
  await expect.poll(worn).toBe(2)
  await tab('Calendar').click()
  await page.getByRole('button', { name: /from this day/ }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Remove' }).click()
  await expect.poll(worn).toBe(0)
  await wear()
  await expect.poll(worn).toBe(2)
  await page.getByRole('button', { name: 'Undo' }).first().click()
  await expect(page.getByRole('button', { name: 'Wear this today' })).toBeVisible()
  await expect.poll(worn).toBe(0)
})

test('a double tap on Laundry moves one piece, not all of them', async ({ page }) => {
  await adminClient().from('clothing_items').update({ laundry_status: 'worn' }).eq('user_id', user.id)
  await page.goto('/laundry')
  const first = page.getByRole('button', { name: /^Laundry: / }).first()
  await first.scrollIntoViewIfNeeded()
  const box = (await first.boundingBox())!
  const at = [box.x + box.width / 2, box.y + box.height / 2] as const
  await page.mouse.click(...at)
  await expect(page.getByRole('heading', { name: 'In the laundry · 1' })).toBeVisible()
  await page.mouse.click(...at)
  await page.waitForTimeout(300)
  await expect(page.getByRole('heading', { name: 'In the laundry · 1' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Worn since washing · 3' })).toBeVisible()
})

test('an outfit half made is kept, whichever way you leave', async ({ page }) => {
  await page.goto('/outfits')
  const start = () => page.locator('a[href="/outfits/new"]').first().click()
  await start()
  await page.getByLabel('Name').fill('Gala night')
  await page.goBack()
  await expect(page).toHaveURL(/\/outfits$/)
  await start()
  await expect(page.getByText("You hadn't finished this")).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('Gala night')

  // Cancel asks, even when only the name was typed
  const asked: string[] = []
  page.once('dialog', (d) => { asked.push(d.message()); void d.dismiss() })
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page.getByLabel('Name')).toHaveValue('Gala night')
  expect(asked).toHaveLength(1)
  page.once('dialog', (d) => void d.accept())
  await page.getByRole('button', { name: 'Cancel' }).click()
  await expect(page).toHaveURL(/\/outfits$/)

  // Discarded: a fresh form, and leaving it untouched keeps nothing
  await start()
  await expect(page.getByLabel('Name')).not.toHaveValue('Gala night')
  await page.goBack()
  await start()
  await expect(page.getByRole('button', { name: 'Save outfit' })).toBeVisible()
  await expect(page.getByText("You hadn't finished this")).toHaveCount(0)
})

test('reloading while a save is on its way does not offer it again', async ({ page }) => {
  const admin = adminClient()
  const count = async (table: 'wishlist_items' | 'outfits' | 'clothing_items', name: string) => (await admin.from(table).select('id').eq('user_id', user.id).eq('name', name)).data?.length
  /** It reaches the server, but the reply never comes back. */
  const noReply = (path: string) => page.route(path, async (route) => { if (route.request().method() === 'POST') await route.fetch(); else await route.fallback() })

  await noReply('**/rest/v1/wishlist_items*')
  await page.goto('/wishlist/new')
  await page.getByLabel('Name').fill('Overshirt')
  await page.getByRole('button', { name: 'Add to wishlist' }).click()
  await expect.poll(() => count('wishlist_items', 'Overshirt')).toBe(1)
  await page.reload()
  await expect(page.getByText('Overshirt was saved')).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('')

  await noReply('**/rest/v1/rpc/save_outfit*')
  await page.goto('/outfits/new')
  await page.getByLabel('Name').fill('Gala night')
  await page.getByRole('button', { name: 'Save outfit' }).click()
  await expect.poll(() => count('outfits', 'Gala night')).toBe(1)
  await page.reload()
  await expect(page.getByText('Gala night was saved')).toBeVisible()
  await expect(page.getByLabel('Name')).not.toHaveValue('Gala night')

  await noReply('**/rest/v1/clothing_items*')
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'navy.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1f2a44') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Lucky shirt')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect.poll(() => count('clothing_items', 'Lucky shirt')).toBe(1)
  await page.reload()
  await expect(page.getByText('Lucky shirt was saved')).toBeVisible()
  await expect(page.getByText('Start with a photo')).toBeVisible()
})

test('trying an outfit again after a lost reply updates it instead of making two', async ({ page }) => {
  await page.goto('/outfits/new')
  await page.getByLabel('Name').fill('Brunch')
  let down = true
  await page.route(/rest\/v1\/(rpc\/save_outfit|outfits)/, async (route) => {
    if (!down) return route.fallback()
    if (route.request().url().includes('save_outfit')) await route.fetch()
    await route.abort()
  })
  await page.getByRole('button', { name: 'Save outfit' }).click()
  await expect(page.getByText("Couldn't save this outfit. Check your connection and try again.")).toBeVisible()
  down = false
  await page.getByLabel('Name').fill('Late brunch')
  await page.getByRole('button', { name: 'Save outfit' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Late brunch' })).toBeVisible()
  expect((await adminClient().from('outfits').select('name').eq('user_id', user.id)).data).toEqual([{ name: 'Late brunch' }])
})

test('a save that finishes after going back leaves you where you are', async ({ page }) => {
  await page.goto('/wishlist')
  await page.route('**/rest/v1/wishlist_items*', async (route) => {
    if (route.request().method() === 'POST') await new Promise((r) => setTimeout(r, 2000))
    await route.fallback()
  })
  await page.locator('a[href="/wishlist/new"]').first().click()
  await page.getByLabel('Name').fill('Overshirt')
  await page.getByRole('button', { name: 'Add to wishlist' }).click()
  await page.goBack()
  await expect(page).toHaveURL(/\/wishlist$/)
  await page.getByRole('navigation', { name: 'Primary' }).getByRole('link', { name: 'Outfits' }).click()
  await page.locator('a[href="/outfits/new"]').first().click()
  await page.getByLabel('Name').fill('Typing away')
  await expect(page.getByText('Overshirt added to your wishlist')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(page).toHaveURL(/outfits\/new/)
  await expect(page.getByLabel('Name')).toHaveValue('Typing away')
})

test('the crop screen holds the keyboard, Escape cancels it, and a damaged photo is explained', async ({ page }) => {
  await page.goto('/wardrobe/new')
  const pick = (name: string, buffer: Buffer) => page.getByTestId('photo-library-input').setInputFiles({ name, mimeType: 'image/png', buffer })
  const inside = () => page.evaluate(`!!document.activeElement.closest('[role=dialog]')`)
  const crop = page.getByRole('dialog', { name: 'Crop photo' })
  await pick('navy.png', garmentPng(400, 500, '#1f2a44'))
  await expect(crop).toBeFocused()
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press('Tab')
    // Tab may step out to the browser itself, never to the page behind
    expect((await inside()) || (await page.evaluate('document.activeElement === document.body'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(crop).toHaveCount(0)
  await expect(page).toHaveURL(/wardrobe\/new/)
  await expect(page.getByText('Start with a photo')).toBeVisible()
  await expect(page.locator('main')).toBeFocused()

  await pick('broken.png', Buffer.from('not a picture'))
  await expect(crop.getByRole('alert')).toContainText("This photo can't be opened")
  await crop.getByRole('button', { name: 'Cancel' }).click()

  // Adding several: the good one is kept, and the other isn't left out in silence
  await page.goto('/wardrobe/batch')
  await page.getByTestId('batch-input').setInputFiles([
    { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not a picture') },
    { name: 'navy.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1f2a44') },
  ])
  await expect(page.getByText("One photo couldn't be opened, so it was left out")).toBeVisible()
  await expect(page.getByTestId('batch-tile')).toHaveCount(1)
})

test('fields clear the bars, and the focus follows what was picked', async ({ page }) => {
  await office()
  await page.goto('/outfits/new')
  const top = page.getByRole('group', { name: 'Top', exact: true })
  const worn = top.getByRole('button', { name: /browse all$/ })
  const other = (await worn.getAttribute('aria-label'))!.startsWith('White tee') ? 'Blue shirt' : 'White tee'
  await worn.focus()
  await page.keyboard.press('Enter')
  await page.getByRole('dialog').getByRole('button', { name: other }).click()
  await expect(top.getByRole('button', { name: `${other}, browse all` })).toBeFocused()

  await page.getByText('Tags and notes').click()
  const tags = page.getByLabel('Tags')
  const save = page.getByRole('button', { name: 'Save outfit' })
  const clear = async (what: typeof tags) => {
    const [field, bar] = [(await what.boundingBox())!, (await save.boundingBox())!]
    return field.y > 48 && field.y + field.height <= bar.y
  }
  // Far down the page, and exactly under the Save bar
  for (const under of [false, true]) {
    await page.getByLabel('Name').focus()
    await page.evaluate('scrollTo(0, 0)')
    if (under) {
      const [field, bar] = [(await tags.boundingBox())!, (await save.boundingBox())!]
      await page.evaluate(`scrollTo(0, ${field.y - bar.y})`)
      expect(await clear(tags)).toBe(false)
    }
    await tags.focus()
    await expect.poll(() => clear(tags)).toBe(true)
  }
  await tags.fill('a tag that is far too long to be saved')
  await tags.press('Enter')
  await expect.poll(() => clear(page.getByRole('alert'))).toBe(true)

  await page.goto('/calendar/plan')
  await page.getByRole('button', { name: 'Choose outfit' }).click()
  await page.getByRole('dialog').getByRole('button', { name: /Office/ }).click()
  await expect(page.getByRole('button', { name: 'Change' })).toBeFocused()
})

test('Undo stays while it has the focus', async ({ page }) => {
  await page.goto(`/wardrobe/${ids.get('White tee')}`)
  await page.getByRole('button', { name: 'Wore it today' }).click()
  const undo = page.getByRole('button', { name: 'Undo' })
  await undo.focus()
  await page.waitForTimeout(8000)
  await expect(undo).toBeFocused()
  await undo.press('Enter')
  await expect(page.getByRole('button', { name: 'Wore it today' })).toBeEnabled()
})
