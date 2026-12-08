import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '../../src/types/database'

export type Client = SupabaseClient<Database>

const url = () => process.env.TEST_SUPABASE_URL!
const opts = { auth: { persistSession: false, autoRefreshToken: false } }

export const anonClient = (): Client => createClient<Database>(url(), process.env.TEST_SUPABASE_ANON_KEY!, opts)
export const adminClient = (): Client => createClient<Database>(url(), process.env.TEST_SUPABASE_SERVICE_KEY!, opts)

export interface TestUser {
  id: string
  email: string
  client: Client
}

/** Create a confirmed user through the normal sign-up path and return a signed-in client. */
export async function createUser(label: string, displayName?: string): Promise<TestUser> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.com`
  const password = `pw-${Math.random().toString(36).slice(2)}-Aa1`
  const client = anonClient()
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { data: displayName ? { display_name: displayName } : {} },
  })
  if (error) throw error
  if (!data.session || !data.user) throw new Error('Expected an immediate session (local email confirmation is off)')
  return { id: data.user.id, email, client }
}

export async function deleteUser(user: TestUser | undefined) {
  if (!user) return
  const admin = adminClient()
  await admin.storage.from('wardrobe').remove([`${user.id}/items/test/photo.webp`])
  await admin.auth.admin.deleteUser(user.id)
}

export async function categoryId(client: Client, slug: string, parentSlug?: string): Promise<string> {
  const { data, error } = await client.from('clothing_categories').select('id, slug, parent_id').is('user_id', null)
  if (error) throw error
  const parent = parentSlug ? data.find((c) => c.slug === parentSlug && c.parent_id === null) : undefined
  const match = data.find((c) => c.slug === slug && (parentSlug ? c.parent_id === parent?.id : c.parent_id === null))
  if (!match) throw new Error(`Category ${slug} not found`)
  return match.id
}
