import { getSupabase } from '@/services/supabase/client'
import type { Category } from './types'

export const MAX_CATEGORY_NAME = 40

/** URL-safe slug from a display name ("Kurta sets" → "kurta-sets"). */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
  return slug || `type-${crypto.randomUUID().slice(0, 6)}`
}

function describe(error: { code?: string; message: string }, name: string): Error {
  if (error.code === '23505') return new Error(`You already have a type called “${name}” here.`)
  if (error.code === '23503') return new Error('This type is still used by some clothes. Move them to another type first.')
  return new Error(error.message)
}

export async function createCategory(input: { parentId: string; name: string; userId: string }): Promise<Category> {
  const name = input.name.trim()
  const { data, error } = await getSupabase()
    .from('clothing_categories')
    .insert({ user_id: input.userId, parent_id: input.parentId, name, slug: slugify(name), sort_order: 900 })
    .select()
    .single()
  if (error) throw describe(error, name)
  return data
}

export async function renameCategory(id: string, rawName: string): Promise<Category> {
  const name = rawName.trim()
  const { data, error } = await getSupabase()
    .from('clothing_categories')
    .update({ name, slug: slugify(name) })
    .eq('id', id)
    .select()
    .single()
  if (error) throw describe(error, name)
  return data
}

export async function deleteCategory(category: Category): Promise<void> {
  const { error } = await getSupabase().from('clothing_categories').delete().eq('id', category.id)
  if (error) throw describe(error, category.name)
}
