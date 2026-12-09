import { getColour } from '@/services/colour/palette'
import type { ClothingItem } from '@/features/clothing/types'
import { labelFor, OCCASIONS } from '@/features/clothing/options'
import { ROLE_BY_ID, roleOrder } from './roles'
import type { OutfitItemRef, OutfitRole, OutfitWithItems, Selection } from './types'

export const MAX_OUTFIT_ITEMS = 20

/** Sort pieces top to toe (stable within a role). */
export function orderSelection(selection: readonly Selection[]): Selection[] {
  return selection
    .map((s, i) => ({ s, i }))
    .sort((a, b) => roleOrder(a.s.role) - roleOrder(b.s.role) || a.i - b.i)
    .map(({ s }) => s)
}

/**
 * Put an item into a role. For single roles (top, bottom…) it replaces the
 * current piece, so any part can be swapped without rebuilding the outfit.
 * An item already used elsewhere in the outfit moves rather than duplicating.
 */
export function placeItem(selection: readonly Selection[], role: OutfitRole, itemId: string, replacing?: string): Selection[] {
  const single = ROLE_BY_ID.get(role)?.single ?? false
  const without = selection.filter(
    (s) => s.itemId !== itemId && s.itemId !== replacing && !(single && s.role === role && replacing === undefined),
  )
  if (without.length >= MAX_OUTFIT_ITEMS) return [...selection]
  const next = [...without]
  // Keep the replaced piece's position.
  const at = replacing ? selection.findIndex((s) => s.itemId === replacing) : -1
  if (at >= 0) next.splice(Math.min(at, next.length), 0, { itemId, role })
  else next.push({ itemId, role })
  return orderSelection(next)
}

export function removeItem(selection: readonly Selection[], itemId: string): Selection[] {
  return selection.filter((s) => s.itemId !== itemId)
}

export function selectionFromOutfit(items: readonly OutfitItemRef[]): Selection[] {
  return [...items].sort((a, b) => a.position - b.position).map((i) => ({ itemId: i.clothing_item_id, role: i.item_role }))
}

/** The next core slot worth filling, as a gentle prompt (nothing is mandatory). */
export function nextSuggestedRole(selection: readonly Selection[]): OutfitRole | null {
  const has = (r: OutfitRole) => selection.some((s) => s.role === r)
  if (has('full_body')) return has('footwear') ? null : 'footwear'
  for (const role of ['top', 'bottom', 'footwear'] as const) if (!has(role)) return role
  return null
}

/** Distinct primary colours, in outfit order (mirrors the database's palette). */
export function paletteOf(selection: readonly Selection[], items: ReadonlyMap<string, ClothingItem>): string[] {
  const colours: string[] = []
  for (const s of selection) {
    const c = items.get(s.itemId)?.primary_colour
    if (c && !colours.includes(c)) colours.push(c)
  }
  return colours.slice(0, 8)
}

/** "Navy & white casual", "Black outfit", or '' when there is nothing to go on. */
export function suggestOutfitName(palette: readonly string[], occasion: string): string {
  const colours = palette.slice(0, 2).map((c) => getColour(c)?.label ?? c)
  const occasionLabel = occasion ? labelFor(OCCASIONS, occasion).toLowerCase() : ''
  if (colours.length === 0) return occasionLabel ? `${labelFor(OCCASIONS, occasion)} outfit` : ''
  const lead = colours.map((c, i) => (i === 0 ? c : c.toLowerCase())).join(' & ')
  return `${lead} ${occasionLabel || 'outfit'}`
}

/** Pieces of a saved outfit in top-to-toe order, skipping any no longer in the wardrobe. */
export function outfitPieces(outfit: OutfitWithItems, items: ReadonlyMap<string, ClothingItem>): ClothingItem[] {
  return orderSelection(selectionFromOutfit(outfit.outfit_items))
    .map((s) => items.get(s.itemId))
    .filter((i): i is ClothingItem => !!i)
}

/** "Navy & white casual", or "Navy & white casual 2" if that name is taken. */
export function uniqueOutfitName(name: string, existing: Iterable<string>): string {
  const taken = new Set([...existing].map((n) => n.trim().toLowerCase()))
  if (!taken.has(name.trim().toLowerCase())) return name
  for (let i = 2; ; i++) if (!taken.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`
}
