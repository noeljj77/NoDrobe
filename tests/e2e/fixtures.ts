import { expect, type Locator, type Page } from '@playwright/test'
import { adminClient } from '../db/helpers'

export interface E2EUser {
  id: string
  email: string
  password: string
}

/** A confirmed throwaway user on the local stack. */
export async function createE2EUser(label: string): Promise<E2EUser> {
  const email = `e2e-${label}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}@example.com`
  const password = `e2e-${Math.random().toString(36).slice(2)}-Aa1`
  const { data, error } = await adminClient().auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { display_name: 'Test Owner' },
  })
  if (error) throw error
  return { id: data.user.id, email, password }
}

/** Remove the user's photos, then the user (rows cascade). */
export async function deleteE2EUser(user: E2EUser | undefined) {
  if (!user) return
  const admin = adminClient()
  for (const kind of ['items', 'wishlist']) {
    const { data: folders } = await admin.storage.from('wardrobe').list(`${user.id}/${kind}`)
    for (const folder of folders ?? []) {
      const { data: files } = await admin.storage.from('wardrobe').list(`${user.id}/${kind}/${folder.name}`)
      await admin.storage.from('wardrobe').remove((files ?? []).map((f) => `${user.id}/${kind}/${folder.name}/${f.name}`))
    }
  }
  await admin.auth.admin.deleteUser(user.id)
}

export async function signIn(page: Page, user: E2EUser) {
  await page.goto('/sign-in')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Test')
}

/** Insert clothing rows directly (no photos) for tests that don't exercise uploading. */
export async function seedItems(user: E2EUser, items: { name: string; section: string; type: string; colour?: string }[]) {
  const admin = adminClient()
  const { data: cats, error } = await admin.from('clothing_categories').select('id, slug, parent_id').is('user_id', null)
  if (error) throw error
  const top = (slug: string) => cats.find((c) => c.slug === slug && c.parent_id === null)!.id
  const sub = (slug: string, parent: string) => cats.find((c) => c.slug === slug && c.parent_id === top(parent))!.id
  const { data, error: insertError } = await admin
    .from('clothing_items')
    .insert(
      items.map((i) => ({
        user_id: user.id,
        name: i.name,
        category_id: top(i.section),
        subcategory_id: sub(i.type, i.section),
        primary_colour: i.colour ?? null,
      })),
    )
    .select('id, name')
  if (insertError) throw insertError
  return new Map(data.map((r) => [r.name, r.id]))
}

/** Insert a saved outfit directly (pieces in order, first role per piece as given). */
export async function seedOutfit(user: E2EUser, name: string, pieces: { id: string; role: string }[]) {
  const admin = adminClient()
  const { data: outfit, error } = await admin.from('outfits').insert({ user_id: user.id, name }).select('id').single()
  if (error) throw error
  const { error: itemsError } = await admin.from('outfit_items').insert(
    pieces.map((p, position) => ({ outfit_id: outfit.id, clothing_item_id: p.id, item_role: p.role as 'top', position })),
  )
  if (itemsError) throw itemsError
  return outfit.id
}

/**
 * Tap a button that opens a sheet, tapping again if the screen was still settling: React Router
 * restores the scroll position once more just after a page load, and a tap in that instant misses.
 */
export async function openSheet(button: Locator) {
  const dialog = button.page().getByRole('dialog')
  await expect(async () => {
    if (!(await dialog.isVisible())) await button.click({ timeout: 2000 })
    await expect(dialog).toBeVisible({ timeout: 2000 })
  }).toPass({ timeout: 15000 })
}
