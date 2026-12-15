import { expect, test } from '@playwright/test'
import { adminClient } from '../db/helpers'
import { createE2EUser, deleteE2EUser, signIn, type E2EUser } from './fixtures'
import { garmentPng } from './png'

/**
 * The core wardrobe journey on an iPhone-sized WebKit browser:
 * sign in → add a photographed item → find it → wear it → edit it → delete it.
 */
test.describe.configure({ mode: 'serial' })

/** The bit of a canvas the tests read (they're typed without the browser's own types). */
type Pixels = { width: number; height: number; getContext: (kind: '2d') => { getImageData: (x: number, y: number, w: number, h: number) => { data: number[] } } }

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

  // The background is removed on the phone (a stand-in model in tests)
  await expect(page.getByText('Cutting out…')).toBeHidden()
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Cut out' })).toBeChecked()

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
  // Photo, thumbnail and the uncut original (the background was removed).
  expect(before.data).toHaveLength(3)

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

test('a back photo, switching to the original, and a calm fallback', async ({ page }) => {
  // Keep a list of every canvas the app makes, to check none is left holding memory
  await page.addInitScript(`{
    const make = Document.prototype.createElement
    window.__canvases = []
    Document.prototype.createElement = function (tag, ...rest) {
      const el = make.call(this, tag, ...rest)
      if (String(tag).toLowerCase() === 'canvas') window.__canvases.push(el)
      return el
    }
  }`)
  await signIn(page, user)
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#b3261e') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText('Cutting out…')).toBeHidden()

  // Touch up the front cut-out by hand: erase a stroke, undo it, erase again, done
  await page.getByRole('button', { name: 'Touch up front' }).click()
  const touchUp = page.getByRole('dialog', { name: 'Touch up the front' })
  const canvas = touchUp.locator('canvas')
  await expect(canvas).toBeVisible()
  // The photo fills the space between the bars at its own shape (400 × 500 here)
  const screenSize = page.viewportSize()!
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeGreaterThan(screenSize.width * 0.6)
  const box = (await canvas.boundingBox())!
  expect(Math.abs(box.width / box.height - 0.8)).toBeLessThan(0.02)
  expect(box.y + box.height).toBeLessThan(screenSize.height - 180)
  const stroke = async () => {
    await page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.1)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.2, { steps: 5 })
    await page.mouse.up()
  }
  // Moving the brush slider shows the brush on the photo at its size, then hides it
  const preview = touchUp.getByTestId('brush-preview')
  await touchUp.getByLabel('Brush size').fill('60')
  await expect(preview).toHaveAttribute('data-showing', '')
  expect((await preview.boundingBox())!.width).toBeCloseTo(60, 0)
  await expect(preview).not.toHaveAttribute('data-showing')
  await touchUp.getByLabel('Brush size').fill('28')
  await stroke()
  await touchUp.getByRole('button', { name: 'Undo' }).click()
  await expect(touchUp.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await touchUp.getByText('Restore').click()
  await touchUp.getByText('Erase').click()
  await stroke()
  // Erased parts turn light straight away (the garment is dark red there)
  const blueAt = (view: typeof canvas, fx: number, fy: number) =>
    view.evaluate((c: unknown, [x, y]) => (c as Pixels).getContext('2d').getImageData((c as Pixels).width * x!, (c as Pixels).height * y!, 1, 1).data[2]!, [fx, fy])
  expect(await blueAt(canvas, 0.45, 0.19)).toBeGreaterThan(150)
  expect(await blueAt(canvas, 0.5, 0.5)).toBeLessThan(60)
  await touchUp.getByRole('button', { name: 'Done' }).click()
  await expect(touchUp).toBeHidden()
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Cut out' })).toBeChecked()
  // iPhones share a small pool of canvas memory: after the photo, cut-out and touch-up, none is still holding any
  const holding = () => page.evaluate(`window.__canvases.filter((c) => c.width * c.height > 0).length`)
  await expect.poll(holding).toBe(0)

  // Back photo, kept as the original
  await page.getByTestId('back-photo-library-input').setInputFiles({ name: 'tee-back.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#b3261e') })
  await expect(page.getByRole('dialog', { name: 'Crop photo' })).toContainText('Frame the back')
  // The crop screen fills exactly the screen, with its button in reach (clicking alone would scroll to it)
  const screen = page.viewportSize()!
  await expect
    .poll(() => page.getByRole('dialog', { name: 'Crop photo' }).boundingBox())
    .toEqual({ x: 0, y: 0, width: screen.width, height: screen.height })
  await expect(page.getByRole('button', { name: 'Use photo' })).toBeInViewport({ ratio: 1 })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText('Cutting out…')).toBeHidden()
  const backSwitch = page.getByRole('group', { name: 'Back photo background' })
  await backSwitch.getByText('Original').click()
  await expect(backSwitch.getByRole('radio', { name: 'Original' })).toBeChecked()

  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'T-shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Red tee')
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page).toHaveURL(/\/wardrobe$/)

  // Detail: front and back
  await page.getByRole('link', { name: /Red tee/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red tee' })).toBeVisible()
  const itemId = page.url().split('/').pop()!
  await expect(page.getByRole('img', { name: 'Red tee, front' })).toBeVisible()
  await page.getByRole('button', { name: 'Show back' }).click()
  await expect(page.getByRole('button', { name: 'Show back' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByRole('img', { name: 'Red tee, back' })).toBeVisible()

  const admin = adminClient()
  const { data: row } = await admin.from('clothing_items').select('*').eq('id', itemId).single()
  expect(row!.original_image_path).toMatch(/-original\.\w+$/)
  expect(row!.back_image_path).toMatch(/-back\.\w+$/)
  expect(row!.back_original_image_path).toBeNull()
  const files = await admin.storage.from('wardrobe').list(`${user.id}/items/${itemId}`)
  expect(files.data).toHaveLength(5)

  // Edit: the saved cut-out can be touched up again, from where it was left (the erased stroke is still there)
  await page.getByRole('link', { name: 'Edit item' }).click()
  await page.getByRole('button', { name: 'Touch up front' }).click()
  await expect(canvas).toBeVisible()
  await expect(touchUp.getByRole('button', { name: 'Done' })).toBeEnabled()
  expect(await blueAt(canvas, 0.45, 0.19)).toBeGreaterThan(150)
  expect(await blueAt(canvas, 0.5, 0.5)).toBeLessThan(60)
  await touchUp.getByRole('button', { name: 'Cancel' }).click()
  await page.getByRole('button', { name: 'Touch up front' }).click()
  await expect(touchUp.getByRole('button', { name: 'Done' })).toBeEnabled()
  const middle = (await canvas.boundingBox())!
  await page.mouse.move(middle.x + middle.width * 0.4, middle.y + middle.height * 0.5)
  await page.mouse.down()
  await page.mouse.move(middle.x + middle.width * 0.6, middle.y + middle.height * 0.5, { steps: 5 })
  await page.mouse.up()
  await touchUp.getByRole('button', { name: 'Done' }).click()
  await expect(touchUp).toBeHidden()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red tee' })).toBeVisible()
  const { data: touched } = await admin.from('clothing_items').select('*').eq('id', itemId).single()
  expect(touched!.image_path).not.toBe(row!.image_path)
  expect(touched!.original_image_path).toMatch(/-original\.\w+$/)
  expect(touched!.back_image_path).toBe(row!.back_image_path)

  // A piece saved before outlines were kept: the cut-out is made again, then opens for touching up
  const older = await admin.storage.from('wardrobe').update(touched!.original_image_path!, garmentPng(400, 500, '#b3261e'), { contentType: 'image/png' })
  expect(older.error).toBeNull()
  await page.getByRole('link', { name: 'Edit item' }).click()
  await page.getByRole('button', { name: 'Touch up front' }).click()
  await expect(touchUp.getByRole('button', { name: 'Done' })).toBeEnabled()
  expect(await blueAt(canvas, 0.45, 0.19)).toBeLessThan(60)
  await touchUp.getByRole('button', { name: 'Cancel' }).click()

  // Edit: remove the back photo; its files go too
  await page.getByRole('button', { name: 'Remove back photo' }).click()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Red tee' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Show back' })).toHaveCount(0)
  await expect.poll(async () => (await admin.storage.from('wardrobe').list(`${user.id}/items/${itemId}`)).data?.length).toBe(3)

  // When background removal can't run, the original photo is kept with a calm note
  await page.addInitScript("window.__NODROBE_CUTOUT__ = 'fail'")
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'x.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#2e7d32') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText("Kept your original photo. Background removal isn't available right now.").first()).toBeVisible()
  await expect(page.getByRole('group', { name: 'Front photo background' }).getByRole('radio', { name: 'Original' })).toBeChecked()
  await expect(page.getByRole('button', { name: 'Save to wardrobe' })).toBeEnabled()
})

test('saving never waits for background removal, and a crash is not repeated', async ({ page }) => {
  await signIn(page, user)
  await page.addInitScript("window.__NODROBE_CUTOUT__ = 'hang'")
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#b3261e') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText('Cutting out…')).toBeVisible()

  // Something is missing: the app says what, even when the field is off screen
  await page.getByRole('button', { name: 'Save to wardrobe' }).click()
  await expect(page.locator('[data-sonner-toast]').getByText('Choose a category')).toBeVisible()

  // The phone closed the app in the middle: the next photo doesn't start the same work by itself
  await page.addInitScript("localStorage.setItem('nodrobe.cutout.running', '1')")
  await page.goto('/wardrobe/new')
  await page.getByTestId('photo-library-input').setInputFiles({ name: 'tee.png', mimeType: 'image/png', buffer: garmentPng(400, 500, '#b3261e') })
  await page.getByRole('button', { name: 'Use photo' }).click()
  await expect(page.getByText(/closed the app last time/).first()).toBeVisible()
  await expect(page.getByText('Cutting out…')).toBeHidden()

  // Asked for by hand it tries again, and saving goes through while it's still working
  await page.getByRole('group', { name: 'Front photo background' }).getByText('Cut out').click()
  await expect(page.getByText('Cutting out…')).toBeVisible()
  await page.getByRole('radio', { name: 'Tops', exact: true }).click()
  await page.getByRole('radio', { name: 'T-shirts', exact: true }).click()
  await page.getByLabel('Name').fill('Quick tee')
  await page.getByRole('button', { name: 'Save to wardrobe' }).dispatchEvent('click')
  await expect(page).toHaveURL(/\/wardrobe$/)
  await expect(page.getByRole('link', { name: /Quick tee/ })).toBeVisible()
})
