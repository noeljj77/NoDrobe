import type { Database } from '@/types/database'

export type LaundryStatus = Database['public']['Enums']['laundry_status']

export interface Option<T extends string = string> {
  value: T
  label: string
}

export const LAUNDRY_STATUSES: readonly Option<LaundryStatus>[] = [
  { value: 'clean', label: 'Clean' },
  { value: 'worn', label: 'Worn' },
  { value: 'in_laundry', label: 'In laundry' },
]

export const OCCASIONS: readonly Option[] = [
  { value: 'college', label: 'College' },
  { value: 'casual', label: 'Casual' },
  { value: 'smart-casual', label: 'Smart casual' },
  { value: 'formal', label: 'Formal' },
  { value: 'party', label: 'Party' },
  { value: 'date', label: 'Date' },
  { value: 'travel', label: 'Travel' },
  { value: 'gym', label: 'Gym' },
  { value: 'traditional', label: 'Traditional' },
  { value: 'special-event', label: 'Special event' },
]

export const STYLES: readonly Option[] = [
  { value: 'minimalist', label: 'Minimalist' },
  { value: 'streetwear', label: 'Streetwear' },
  { value: 'casual', label: 'Casual' },
  { value: 'smart-casual', label: 'Smart casual' },
  { value: 'business-casual', label: 'Business casual' },
  { value: 'formal', label: 'Formal' },
  { value: 'old-money', label: 'Old money' },
  { value: 'sporty', label: 'Sporty' },
  { value: 'traditional', label: 'Traditional' },
]

export const SEASONS: readonly Option[] = [
  { value: 'summer', label: 'Summer' },
  { value: 'monsoon', label: 'Monsoon' },
  { value: 'winter', label: 'Winter' },
  { value: 'spring', label: 'Spring' },
  { value: 'autumn', label: 'Autumn' },
  { value: 'all-year', label: 'All year' },
]

export const PATTERNS: readonly Option[] = [
  { value: 'solid', label: 'Solid' },
  { value: 'striped', label: 'Striped' },
  { value: 'checked', label: 'Checked' },
  { value: 'printed', label: 'Printed' },
  { value: 'graphic', label: 'Graphic' },
  { value: 'floral', label: 'Floral' },
  { value: 'textured', label: 'Textured' },
  { value: 'colour-block', label: 'Colour block' },
  { value: 'other', label: 'Other' },
]

export const MATERIAL_SUGGESTIONS = [
  'Cotton', 'Linen', 'Denim', 'Wool', 'Polyester', 'Silk', 'Leather', 'Suede', 'Fleece', 'Nylon', 'Khadi', 'Corduroy', 'Knit', 'Canvas',
]

export function labelFor(options: readonly Option[], value: string | null | undefined): string {
  if (!value) return ''
  return options.find((o) => o.value === value)?.label ?? value
}
