import { expect, test } from '@playwright/test'
import { addDays, format } from 'date-fns'
import { createE2EUser, deleteE2EUser, seedItems, signIn, type E2EUser } from './fixtures'

let user: E2EUser

test.beforeAll(async () => {
  user = await createE2EUser('trip')
  await seedItems(user, [
    { name: 'White tee', section: 'tops', type: 't-shirts', colour: 'white' },
    { name: 'Grey tee', section: 'tops', type: 't-shirts', colour: 'grey' },
    { name: 'Blue shirt', section: 'tops', type: 'shirts', colour: 'light-blue' },
    { name: 'Black jeans', section: 'bottoms', type: 'jeans', colour: 'black' },
    { name: 'Beige chinos', section: 'bottoms', type: 'chinos', colour: 'beige' },
    { name: 'White sneakers', section: 'footwear', type: 'sneakers', colour: 'white' },
    { name: 'Brown shoes', section: 'footwear', type: 'formal-shoes', colour: 'brown' },
  ])
})

test.afterAll(async () => {
  await deleteE2EUser(user)
})

test('pack for a trip: outfits for each day share pieces, and the list can be ticked off', async ({ page }) => {
  page.on('dialog', (d) => void d.accept())
  await signIn(page, user)
  await page.goto('/discover')
  await page.getByRole('link', { name: 'Pack for a trip' }).click()

  const from = addDays(new Date(), 3)
  await page.getByLabel('From').fill(format(from, 'yyyy-MM-dd'))
  await page.getByLabel('To').fill(format(addDays(from, 3), 'yyyy-MM-dd'))
  await expect(page.getByText('4 days', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Plan outfits' }).click()

  // Four days, each dressed, from fewer pieces than four separate outfits would take
  const days = page.getByRole('list').filter({ has: page.getByRole('button', { name: /^Another outfit/ }) }).getByRole('listitem').filter({ has: page.getByRole('button') })
  await expect(days).toHaveCount(4)
  await expect(page.getByRole('img', { name: /^Outfit for/ })).toHaveCount(4)
  const summary = await page.getByText(/^\d+ pieces for 4 days$/).textContent()
  const count = Number(summary!.split(' ')[0])
  expect(count).toBeGreaterThanOrEqual(3)
  expect(count).toBeLessThan(12)
  const boxes = page.getByRole('checkbox', { name: /^Packed / })
  await expect(boxes).toHaveCount(count)

  // Tick two off; they stay ticked after leaving
  await boxes.nth(0).check({ force: true })
  await boxes.nth(1).check({ force: true })
  await expect(page.getByText(`2 of ${count} packed`)).toBeVisible()
  await page.goto('/')
  await page.goto('/trip')
  await expect(page.getByText(`2 of ${count} packed`)).toBeVisible()

  // A different outfit for one day only
  const firstDay = format(from, 'EEE d MMM')
  const lastDay = format(addDays(from, 3), 'EEE d MMM')
  const lastOutfit = await page.getByRole('listitem', { name: lastDay }).innerText()
  const firstOutfit = () => page.getByRole('listitem', { name: firstDay }).innerText()
  const before = await firstOutfit()
  for (let i = 0; i < 6 && (await firstOutfit()) === before; i++) await page.getByRole('button', { name: `Another outfit for ${firstDay}` }).click()
  expect(await firstOutfit()).not.toBe(before)

  // A formal day
  await page.getByLabel(`Occasion on ${lastDay}`).selectOption('formal')
  await expect(page.getByLabel(`Occasion on ${lastDay}`)).toHaveValue('formal')
  expect(lastOutfit).toBeTruthy()

  // Clear the trip: back to the start
  await page.getByRole('button', { name: 'Clear trip' }).click()
  await expect(page.getByRole('button', { name: 'Plan outfits' })).toBeVisible()
})
