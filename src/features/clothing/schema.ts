import { toDateKey } from '@/features/calendar/calendarGrid'
import { z } from 'zod'
import { PALETTE } from '@/services/colour/palette'
import type { LaundryStatus } from './options'
import type { ClothingItem, ClothingItemUpdate } from './types'

const COLOUR_NAMES = new Set(PALETTE.map((c) => c.name))
const optionalText = (max: number, label: string) =>
  z.string().trim().max(max, `${label} must be ${max} characters or fewer`)

/**
 * Form values are kept as strings/arrays exactly as the inputs hold them;
 * `toItemPayload` converts them to database columns. Only name, category,
 * subcategory (and a photo, enforced by the add flow) are required.
 */
export const itemFormSchema = z.object({
  name: z.string().trim().min(1, 'Give this piece a name').max(80, 'Use 80 characters or fewer'),
  category_id: z.string().min(1, 'Choose a category'),
  subcategory_id: z.string().min(1, 'Choose a type'),
  primary_colour: z.string().refine((v) => v === '' || COLOUR_NAMES.has(v), 'Choose a colour from the list'),
  secondary_colour: z.string().refine((v) => v === '' || COLOUR_NAMES.has(v), 'Choose a colour from the list'),
  brand: optionalText(60, 'Brand'),
  size: optionalText(20, 'Size'),
  material: optionalText(60, 'Material'),
  pattern: optionalText(30, 'Pattern'),
  purchase_price: z
    .string()
    .trim()
    .refine((v) => v === '' || /^\d{1,10}(\.\d{1,2})?$/.test(v.replace(/,/g, '')), 'Enter a price like 1499 or 1499.50'),
  purchase_date: z
    .string()
    .refine((v) => v === '' || /^\d{4}-\d{2}-\d{2}$/.test(v), 'Enter a valid date')
    .refine((v) => v === '' || v <= toDateKey(new Date()), "Purchase date can't be in the future"),
  seasons: z.array(z.string()).max(8),
  occasions: z.array(z.string()).max(12),
  style_tags: z.array(z.string()).max(12),
  description: optionalText(1000, 'Description'),
  notes: optionalText(1000, 'Notes'),
  laundry_status: z.enum(['clean', 'worn', 'in_laundry']),
  is_favourite: z.boolean(),
})

export type ItemFormValues = z.infer<typeof itemFormSchema>

export const EMPTY_ITEM_FORM: ItemFormValues = {
  name: '',
  category_id: '',
  subcategory_id: '',
  primary_colour: '',
  secondary_colour: '',
  brand: '',
  size: '',
  material: '',
  pattern: '',
  purchase_price: '',
  purchase_date: '',
  seasons: [],
  occasions: [],
  style_tags: [],
  description: '',
  notes: '',
  laundry_status: 'clean',
  is_favourite: false,
}

const nullIfEmpty = (v: string) => (v.trim() === '' ? null : v.trim())

/** Convert validated form values to the columns written to clothing_items. */
export function toItemPayload(v: ItemFormValues) {
  return {
    name: v.name.trim(),
    category_id: v.category_id,
    subcategory_id: nullIfEmpty(v.subcategory_id),
    primary_colour: nullIfEmpty(v.primary_colour),
    secondary_colour: v.secondary_colour && v.secondary_colour !== v.primary_colour ? v.secondary_colour : null,
    brand: nullIfEmpty(v.brand),
    size: nullIfEmpty(v.size),
    material: nullIfEmpty(v.material),
    pattern: nullIfEmpty(v.pattern),
    purchase_price: v.purchase_price.trim() === '' ? null : Number(v.purchase_price.replace(/,/g, '')),
    purchase_date: nullIfEmpty(v.purchase_date),
    seasons: [...new Set(v.seasons)],
    occasions: [...new Set(v.occasions)],
    style_tags: [...new Set(v.style_tags)],
    description: nullIfEmpty(v.description),
    notes: nullIfEmpty(v.notes),
    laundry_status: v.laundry_status as LaundryStatus,
    is_favourite: v.is_favourite,
  } satisfies ClothingItemUpdate
}

export function itemToFormValues(item: ClothingItem): ItemFormValues {
  return {
    name: item.name,
    category_id: item.category_id,
    subcategory_id: item.subcategory_id ?? '',
    primary_colour: item.primary_colour ?? '',
    secondary_colour: item.secondary_colour ?? '',
    brand: item.brand ?? '',
    size: item.size ?? '',
    material: item.material ?? '',
    pattern: item.pattern ?? '',
    purchase_price: item.purchase_price === null ? '' : String(item.purchase_price),
    purchase_date: item.purchase_date ?? '',
    seasons: item.seasons,
    occasions: item.occasions,
    style_tags: item.style_tags,
    description: item.description ?? '',
    notes: item.notes ?? '',
    laundry_status: item.laundry_status,
    is_favourite: item.is_favourite,
  }
}
