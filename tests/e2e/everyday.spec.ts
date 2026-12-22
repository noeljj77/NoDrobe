import { expect, test } from '@playwright/test'
import { addMonths, format } from 'date-fns'
import { adminClient } from '../db/helpers'
import { garmentPng } from './png'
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

test('photos still show after the app is closed, even if the saved copy broke', async ({ page }) => {
  // On iPhone, Safari can lose the file behind a photo kept on the phone once the app is closed.
  const admin = adminClient()
  const id = ids.get('Navy chinos')!
  const thumb = `${user.id}/items/${id}/abcd1234-thumb.png`
  const { error } = await admin.storage.from('wardrobe').upload(thumb, garmentPng(80, 100, '#1f2a44'), { contentType: 'image/png' })
  if (error) throw error
  await admin.from('clothing_items').update({ thumbnail_path: thumb }).eq('id', id)

  await signIn(page, user)
  await page.goto('/wardrobe')
  const photo = page.getByRole('img', { name: 'Navy chinos' })
  const loaded = () => photo.evaluate((img: { complete: boolean; naturalWidth: number }) => img.complete && img.naturalWidth > 0)
  await expect.poll(loaded).toBe(true)

  // The copy kept on the phone is there, and then breaks
  const kept = (bytes: number[] | null) =>
    page.evaluate(`new Promise((resolve) => {
      const open = indexedDB.open('nodrobe')
      open.onsuccess = () => {
        const store = open.result.transaction('photos', 'readwrite').objectStore('photos')
        const data = ${JSON.stringify(bytes)}
        const request = data
          ? store.put({ bytes: new Uint8Array(data).buffer, type: 'image/png', size: data.length, usedAt: Date.now() }, ${JSON.stringify(thumb)})
          : store.get(${JSON.stringify(thumb)})
        request.onsuccess = () => resolve(data ? true : !!request.result)
      }
    })`)
  await expect.poll(() => kept(null)).toBe(true)
  await kept([1, 2, 3, 4])

  // Reopened: the tile fetches the photo again instead of staying grey
  await page.reload()
  await expect.poll(loaded).toBe(true)
  await expect(page.getByRole('img', { name: /Navy chinos \(photo unavailable/ })).toHaveCount(0)
})

test('the newer colours can be chosen, saved and searched', async ({ page }) => {
  await signIn(page, user)
  const id = ids.get('White t-shirt')!
  await page.goto(`/wardrobe/${id}/edit`)
  await expect(page.getByLabel('Name')).toHaveValue('White t-shirt') // the form has loaded the piece
  // (The form may load the piece again from the server just after opening; pick until it sticks)
  const turquoise = page.getByRole('radio', { name: 'Turquoise' }).first()
  await expect(async () => {
    await page.getByRole('group', { name: /^Main colour/ }).getByText('Turquoise', { exact: true }).click()
    await expect(turquoise).toBeChecked({ timeout: 1000 })
  }).toPass()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  await expect.poll(async () => (await adminClient().from('clothing_items').select('primary_colour').eq('id', id).single()).data?.primary_colour).toBe('turquoise')

  await page.goto('/wardrobe')
  await page.getByRole('searchbox').fill('aqua')
  await expect(page.getByText('1 piece', { exact: true })).toBeVisible()
})

test('brand and size sit with the main details, not under More details', async ({ page }) => {
  await signIn(page, user)
  for (const url of ['/wardrobe/new', `/wardrobe/${ids.get('Navy chinos')}/edit`]) {
    await page.goto(url)
    if (url.endsWith('new')) {
      await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(200, 250, '#3d6fb6') })
      await page.getByRole('button', { name: 'Use photo' }).click()
    }
    await expect(page.getByLabel('Brand')).toBeVisible()
    await expect(page.getByLabel('Size', { exact: true })).toBeVisible()
    await expect(page.locator('details').getByLabel('Brand')).toHaveCount(0)
  }
  await page.getByLabel('Brand').fill('Uniqlo')
  await page.getByLabel('Size', { exact: true }).fill('32')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  await expect
    .poll(async () => (await adminClient().from('clothing_items').select('brand, size').eq('id', ids.get('Navy chinos')!).single()).data)
    .toEqual({ brand: 'Uniqlo', size: '32' })
})

test('straighten a photo precisely, while adding and again when editing', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#2f4fb5') })
  const cropper = page.getByRole('dialog', { name: 'Crop photo' })
  const zoom = cropper.getByLabel('Zoom')
  await expect(zoom).toHaveValue('1')

  // Straightening shows the angle and zooms in just enough to hide empty corners; tapping the angle levels it again
  await cropper.getByLabel('Straighten', { exact: true }).fill('-8.5')
  await expect(cropper.getByRole('button', { name: 'Straighten: back to level' })).toHaveText('−8.5°')
  await expect.poll(async () => Number(await zoom.inputValue())).toBeGreaterThan(1.1)
  await cropper.getByRole('button', { name: 'Straighten: back to level' }).click()
  await expect(cropper.getByRole('button', { name: 'Straighten: back to level' })).toHaveText('0°')
  await cropper.getByLabel('Straighten', { exact: true }).fill('12')
  // Zooming back out keeps the whole photo; the corners it leaves are white
  await zoom.fill('1')
  await cropper.getByRole('button', { name: 'Use photo' }).click()
  await expect(cropper).toBeHidden()
  await expect(page.getByText('Cutting out…')).toBeHidden()

  // The turned photo has no dark corners
  const front = page.getByRole('img', { name: /^Front photo of/ })
  const cornerBrightness = () =>
    page.evaluate(`(async () => {
      const img = document.querySelector('img[alt^="Front photo of"]')
      await img.decode()
      const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
      const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0)
      const corners = [[2, 2], [c.width - 3, 2], [2, c.height - 3], [c.width - 3, c.height - 3]]
      const v = corners.map(([x, y]) => { const d = ctx.getImageData(x, y, 1, 1).data; return (d[0] + d[1] + d[2]) / 3 })
      c.width = c.height = 0
      return Math.min(...v)
    })()`)
  // (The cut-out always sits on the light backing: look at the turned photo itself)
  const background = page.getByRole('group', { name: 'Front photo background' })
  const cutoutSrc = await front.getAttribute('src')
  await background.getByText('Original').click()
  await expect(front).not.toHaveAttribute('src', cutoutSrc!)
  expect(await cornerBrightness()).toBeGreaterThan(250) // white (the photo's own background is a warmer 240)

  // Crop & rotate (for the original photo) opens the whole photo again; cancelling keeps the photo as it was
  const before = await front.getAttribute('src')
  await page.getByRole('button', { name: 'Crop & rotate front' }).click()
  await expect(cropper).toBeVisible()
  await cropper.getByRole('button', { name: 'Cancel' }).click()
  await expect(cropper).toBeHidden()
  await expect(front).toHaveAttribute('src', before!)

  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Tilted shirt')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)

  // Editing: straighten the saved photo, and the piece gets the new one
  const { data: saved } = await adminClient().from('clothing_items').select('id, image_path').eq('user_id', user.id).eq('name', 'Tilted shirt').single()
  await page.goto(`/wardrobe/${saved!.id}/edit`)
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Original' })).toBeChecked()
  await page.getByRole('button', { name: 'Crop & rotate front' }).click()
  await cropper.getByLabel('Straighten', { exact: true }).fill('-4')
  await cropper.getByRole('button', { name: 'Use photo' }).click()
  await expect(cropper).toBeHidden()
  await expect(page.getByText('Cutting out…')).toBeHidden()
  // Still the original photo, as it was
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Original' })).toBeChecked()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Changes saved')).toBeVisible()
  await expect
    .poll(async () => (await adminClient().from('clothing_items').select('image_path').eq('id', saved!.id).single()).data?.image_path)
    .not.toBe(saved!.image_path)
})

test('rotate a finished cut-out, touch-ups and all', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#6c4a8c') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText('Cutting out…')).toBeHidden()

  // A touch-up first
  await page.getByRole('button', { name: 'Touch up front' }).click()
  const touchUp = page.getByRole('dialog', { name: 'Touch up the front' })
  const canvas = touchUp.locator('canvas')
  await expect.poll(async () => (await canvas.boundingBox())?.width ?? 0).toBeGreaterThan(100)
  const box = (await canvas.boundingBox())!
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.2)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * 0.7, box.y + box.height * 0.2, { steps: 5 })
  await page.mouse.up()
  await touchUp.getByRole('button', { name: 'Done' }).click()
  await expect(touchUp).toBeHidden()

  // Rotate it: a fine turn and a quarter turn back and forth, then done
  const front = page.getByRole('img', { name: /^Front photo of/ })
  const touched = await front.getAttribute('src')
  await page.getByRole('button', { name: 'Rotate front cut-out' }).click()
  const rotate = page.getByRole('dialog', { name: 'Rotate the front' })
  await rotate.getByLabel('Turn', { exact: true }).fill('-6.5')
  await rotate.getByRole('button', { name: 'Turn right 90 degrees' }).click()
  await rotate.getByRole('button', { name: 'Turn left 90 degrees' }).click()
  await expect(rotate.getByRole('button', { name: 'Turn: back to how it was made' })).toHaveText('−6.5°')
  await rotate.getByRole('button', { name: 'Done' }).click()
  await expect(rotate).toBeHidden()
  await expect(front).not.toHaveAttribute('src', touched!)
  // Original photos are framed again with Crop & rotate; a cut-out is turned as it is
  await expect(page.getByRole('button', { name: 'Crop & rotate front' })).toHaveCount(0)

  // Touching up again keeps the turn
  await page.getByRole('button', { name: 'Touch up front' }).click()
  await touchUp.getByRole('button', { name: 'Done' }).click()
  await expect(touchUp).toBeHidden()

  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Turned shirt')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)

  // The turn is kept with the saved photo, and is there when editing
  const { data: saved } = await adminClient().from('clothing_items').select('id').eq('user_id', user.id).eq('name', 'Turned shirt').single()
  await page.goto(`/wardrobe/${saved!.id}/edit`)
  await page.getByRole('button', { name: 'Rotate front cut-out' }).click()
  await expect(rotate.getByRole('button', { name: 'Turn: back to how it was made' })).toHaveText('−6.5°')

  // Turn the saved one further and save the change
  await rotate.getByRole('button', { name: 'Turn right 90 degrees' }).click()
  await rotate.getByRole('button', { name: 'Done' }).click()
  await expect(rotate).toBeHidden()
  const { data: before } = await adminClient().from('clothing_items').select('image_path, original_image_path').eq('id', saved!.id).single()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Changes saved')).toBeVisible({ timeout: 20_000 })
  const { data: after } = await adminClient().from('clothing_items').select('image_path, original_image_path').eq('id', saved!.id).single()
  expect(after!.image_path).not.toBe(before!.image_path)
  // The saved original carries the new turn
  const { data: file } = await adminClient().storage.from('wardrobe').download(after!.original_image_path!)
  const tail = new Uint8Array(await file!.arrayBuffer()).slice(-8)
  expect(String.fromCharCode(...tail)).toBe('NDOUTLN2')
})

test('a piece left half-added comes back with its photo after reopening, and saves', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#1d6f72') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText('Cutting out…')).toBeHidden()
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'Shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Draft shirt')
  await page.waitForTimeout(1500) // the draft is kept a moment after typing

  // Reopened: the photo is kept on the phone as bytes, so it shows and uploads
  await page.reload()
  await expect(page.getByText("You hadn't finished this, so it was kept on this phone.")).toBeVisible()
  await expect(page.getByLabel('Name')).toHaveValue('Draft shirt')
  const front = page.getByRole('img', { name: /^Front photo of/ })
  await expect.poll(() => front.evaluate((img: { complete: boolean; naturalWidth: number }) => img.complete && img.naturalWidth > 0)).toBe(true)
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)
  const { data } = await adminClient().from('clothing_items').select('image_path, thumbnail_path').eq('user_id', user.id).eq('name', 'Draft shirt').single()
  expect(data!.image_path).toBeTruthy()
  expect(data!.thumbnail_path).toBeTruthy()
})

test('a problem on the phone is noted, shown in Settings, and can be cleared', async ({ page }) => {
  await signIn(page, user)
  await page.goto('/')
  // Something fails that nothing else catches (with a signed link, whose token must not be kept)
  await page.evaluate(`setTimeout(() => { throw new Error('Test failure at https://example.supabase.co/x.webp?token=secret123') })`)
  await expect
    .poll(async () => (await adminClient().from('problem_reports').select('area, message, device, app_version').eq('user_id', user.id).eq('area', 'uncaught')).data)
    .toEqual([expect.objectContaining({ area: 'uncaught', message: expect.stringContaining('Test failure at https://example.supabase.co/x.webp') })])
  const { data } = await adminClient().from('problem_reports').select('message, device').eq('user_id', user.id).eq('area', 'uncaught').single()
  expect(data!.message).not.toContain('secret123')
  expect(data!.device).toContain('|')

  await page.goto('/settings')
  await page.getByRole('link', { name: /Problem reports/ }).click()
  await expect(page.getByText(/^Uncaught Error: Test failure|^Test failure/)).toBeVisible()
  await page.getByRole('button', { name: 'Clear all' }).click()
  await expect(page.getByText('Nothing has gone wrong')).toBeVisible()
  await expect.poll(async () => (await adminClient().from('problem_reports').select('id').eq('user_id', user.id)).data).toEqual([])
})
