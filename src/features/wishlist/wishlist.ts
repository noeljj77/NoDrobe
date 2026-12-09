import { z } from 'zod'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { EMPTY_ITEM_FORM, type ItemFormValues } from '@/features/clothing/schema'
import type { CategoryIndex } from '@/features/clothing/types'
import { PALETTE } from '@/services/colour/palette'
import type { WishlistItem, WishlistPriority, WishlistUpdate } from './types'

export const PRIORITIES: { value: WishlistPriority; label: string }[] = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
]
const PRIORITY_RANK: Record<WishlistPriority, number> = { high: 0, medium: 1, low: 2 }

const COLOUR_NAMES = new Set(PALETTE.map((c) => c.name))
const optionalText = (max: number, label: string) => z.string().trim().max(max, `${label} must be ${max} characters or fewer`)

/** Add a scheme to a pasted link like "zara.com/item"; empty stays empty. */
export function normaliseUrl(raw: string): string {
  const v = raw.trim()
  if (!v) return ''
  return /^https?:\/\//i.test(v) ? v : `https://${v}`
}

function isWebUrl(v: string): boolean {
  try {
    const url = new URL(v)
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.')
  } catch {
    return false
  }
}

/** Shop name for display: "www.zara.com/in/..." → "zara.com". */
export function shopName(url: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

export const wishlistFormSchema = z.object({
  name: z.string().trim().min(1, 'Give this a name').max(80, 'Use 80 characters or fewer'),
  /** A section or a type (the most specific one chosen). */
  category_id: z.string(),
  brand: optionalText(60, 'Brand'),
  colour: z.string().refine((v) => v === '' || COLOUR_NAMES.has(v), 'Choose a colour from the list'),
  estimated_price: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{1,10}(\.\d{1,2})?$/.test(v.replace(/,/g, '')), 'Enter a price like 2999 or 2999.50'),
  product_url: z
    .string()
    .max(2000, 'This link is too long')
    .refine((v) => v.trim() === '' || isWebUrl(normaliseUrl(v)), 'Enter a web link, like zara.com/…'),
  priority: z.enum(['low', 'medium', 'high']),
  notes: optionalText(1000, 'Notes'),
})

export type WishlistFormValues = z.infer<typeof wishlistFormSchema>

export const EMPTY_WISHLIST_FORM: WishlistFormValues = {
  name: '',
  category_id: '',
  brand: '',
  colour: '',
  estimated_price: '',
  product_url: '',
  priority: 'medium',
  notes: '',
}

const nullIfEmpty = (v: string) => (v.trim() === '' ? null : v.trim())

export function toWishlistPayload(v: WishlistFormValues) {
  return {
    name: v.name.trim(),
    category_id: v.category_id || null,
    brand: nullIfEmpty(v.brand),
    colour: v.colour || null,
    estimated_price: v.estimated_price.trim() === '' ? null : Number(v.estimated_price.replace(/,/g, '')),
    product_url: nullIfEmpty(normaliseUrl(v.product_url)),
    priority: v.priority,
    notes: nullIfEmpty(v.notes),
  } satisfies WishlistUpdate
}

export function wishlistToFormValues(entry: WishlistItem): WishlistFormValues {
  return {
    name: entry.name,
    category_id: entry.category_id ?? '',
    brand: entry.brand ?? '',
    colour: entry.colour && COLOUR_NAMES.has(entry.colour) ? entry.colour : '',
    estimated_price: entry.estimated_price === null ? '' : String(entry.estimated_price),
    product_url: entry.product_url ?? '',
    priority: entry.priority,
    notes: entry.notes ?? '',
  }
}

/** Wanted first (high priority, then newest); purchased after, most recent purchase first. */
export function sortWishlist(entries: readonly WishlistItem[]): WishlistItem[] {
  return [...entries].sort((a, b) => {
    if (a.purchase_status !== b.purchase_status) return a.purchase_status === 'wanted' ? -1 : 1
    if (a.purchase_status === 'purchased') return (b.purchased_at ?? '').localeCompare(a.purchased_at ?? '')
    return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] || b.created_at.localeCompare(a.created_at)
  })
}

export interface WishlistSummary {
  wanted: number
  purchased: number
  /** Sum of the prices recorded on wanted entries. */
  wantedTotal: number
  /** Wanted entries without a price (so the total is a lower bound). */
  unpriced: number
}

export function summariseWishlist(entries: readonly WishlistItem[]): WishlistSummary {
  const wanted = entries.filter((e) => e.purchase_status === 'wanted')
  return {
    wanted: wanted.length,
    purchased: entries.length - wanted.length,
    wantedTotal: wanted.reduce((t, e) => t + (e.estimated_price ?? 0), 0),
    unpriced: wanted.filter((e) => e.estimated_price === null).length,
  }
}

/** Split a stored category into section and type for the form and the wardrobe. */
export function splitCategory(categoryId: string | null, categories: CategoryIndex): { section: string; type: string } {
  const category = categoryId ? categories.byId.get(categoryId) : undefined
  if (!category) return { section: '', type: '' }
  return category.parent_id ? { section: category.parent_id, type: category.id } : { section: category.id, type: '' }
}

/** Wardrobe form values for a bought wishlist entry. */
export function toItemPrefill(entry: WishlistItem, categories: CategoryIndex, today = toDateKey(new Date())): ItemFormValues {
  const { section, type } = splitCategory(entry.category_id, categories)
  const bought = entry.purchased_at ? toDateKey(new Date(entry.purchased_at)) : today
  return {
    ...EMPTY_ITEM_FORM,
    name: entry.name,
    category_id: section,
    subcategory_id: type,
    primary_colour: entry.colour && COLOUR_NAMES.has(entry.colour) ? entry.colour : '',
    brand: entry.brand ?? '',
    purchase_price: entry.estimated_price === null ? '' : String(entry.estimated_price),
    purchase_date: bought > today ? today : bought,
    notes: entry.notes ?? '',
  }
}
