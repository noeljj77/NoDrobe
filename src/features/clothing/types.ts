import type { Database } from '@/types/database'

export type ClothingItem = Database['public']['Tables']['clothing_items']['Row']
export type ClothingItemInsert = Database['public']['Tables']['clothing_items']['Insert']
export type ClothingItemUpdate = Database['public']['Tables']['clothing_items']['Update']
export type Category = Database['public']['Tables']['clothing_categories']['Row']

/** Fast lookups over the category tree. */
export interface CategoryIndex {
  byId: Map<string, Category>
  topLevel: Category[]
  children: Map<string, Category[]>
  bySlug: Map<string, Category>
}

export function indexCategories(categories: readonly Category[]): CategoryIndex {
  const sorted = [...categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
  const byId = new Map(sorted.map((c) => [c.id, c]))
  const topLevel = sorted.filter((c) => c.parent_id === null)
  const children = new Map<string, Category[]>()
  for (const c of sorted) {
    if (!c.parent_id) continue
    const list = children.get(c.parent_id) ?? []
    list.push(c)
    children.set(c.parent_id, list)
  }
  // Built-in top-level categories own the section slugs used in the UI.
  const bySlug = new Map(topLevel.filter((c) => c.user_id === null).map((c) => [c.slug, c]))
  return { byId, topLevel, children, bySlug }
}
