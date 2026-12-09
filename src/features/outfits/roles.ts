import type { CategoryIndex, ClothingItem } from '@/features/clothing/types'
import type { WardrobeSectionSlug } from '@/constants/categories'
import type { OutfitRole } from './types'

export interface RoleInfo {
  role: OutfitRole
  label: string
  /** Singular label for one piece, e.g. "Accessory". */
  short: string
  /** "Choose a top" */
  prompt: string
  /** Only one piece in this role (picking another replaces it). */
  single: boolean
  /** Wardrobe section the picker opens on. */
  section: WardrobeSectionSlug
}

/** Display and save order: how you'd lay an outfit out, top to toe, then extras. */
export const ROLES: readonly RoleInfo[] = [
  { role: 'outerwear', label: 'Outerwear', short: 'Outerwear', prompt: 'Add outerwear', single: true, section: 'outerwear' },
  { role: 'top', label: 'Top', short: 'Top', prompt: 'Choose a top', single: true, section: 'tops' },
  { role: 'full_body', label: 'Full outfit', short: 'Full outfit', prompt: 'Choose a full outfit piece', single: true, section: 'traditional' },
  { role: 'bottom', label: 'Bottom', short: 'Bottom', prompt: 'Choose a bottom', single: true, section: 'bottoms' },
  { role: 'footwear', label: 'Footwear', short: 'Footwear', prompt: 'Choose footwear', single: true, section: 'footwear' },
  { role: 'accessory', label: 'Accessories', short: 'Accessory', prompt: 'Add an accessory', single: false, section: 'accessories' },
  { role: 'other', label: 'Extra pieces', short: 'Extra', prompt: 'Add another piece', single: false, section: 'all' },
]

export const ROLE_BY_ID = new Map(ROLES.map((r) => [r.role, r]))
export const roleOrder = (role: OutfitRole) => ROLES.findIndex((r) => r.role === role)

/** Traditional wear maps onto the regular slots where it clearly fits. */
const TRADITIONAL_ROLES: Record<string, OutfitRole> = {
  kurtas: 'top',
  'traditional-shirts': 'top',
  'dhoti-mundu': 'bottom',
  'ethnic-trousers': 'bottom',
  'traditional-footwear': 'footwear',
}

const SECTION_ROLES: Record<string, OutfitRole> = {
  tops: 'top',
  bottoms: 'bottom',
  footwear: 'footwear',
  outerwear: 'outerwear',
  accessories: 'accessory',
}

/** The natural role of a piece, from its category and type. */
export function roleForItem(item: ClothingItem, categories: CategoryIndex): OutfitRole {
  const section = categories.byId.get(item.category_id)?.slug ?? ''
  if (section === 'traditional') {
    const sub = item.subcategory_id ? categories.byId.get(item.subcategory_id)?.slug : undefined
    return (sub && TRADITIONAL_ROLES[sub]) || 'full_body'
  }
  return SECTION_ROLES[section] ?? 'other'
}
