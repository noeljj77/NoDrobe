import type { ClothingItem } from '@/features/clothing/types'

export interface LaundryReminder {
  enabled: boolean
  /** Remind when at least this many pieces are in the laundry. */
  threshold: number
}

export const LAUNDRY_REMINDER_KEY = 'laundry.reminder'
export const DEFAULT_REMINDER: LaundryReminder = { enabled: false, threshold: 5 }
export const REMINDER_THRESHOLDS = [3, 5, 8, 12] as const

export function parseReminder(value: unknown): LaundryReminder {
  const v = (value ?? {}) as Partial<LaundryReminder>
  return {
    enabled: v.enabled === true,
    threshold: typeof v.threshold === 'number' && v.threshold >= 1 && v.threshold <= 50 ? Math.round(v.threshold) : DEFAULT_REMINDER.threshold,
  }
}

/** Worn since last wash (most recently worn first) and in the laundry (longest waiting first). */
export function groupLaundry(items: readonly ClothingItem[]): { worn: ClothingItem[]; inLaundry: ClothingItem[] } {
  const byWorn = (a: ClothingItem, b: ClothingItem) => (b.last_worn_on ?? '').localeCompare(a.last_worn_on ?? '') || a.name.localeCompare(b.name)
  return {
    worn: items.filter((i) => i.laundry_status === 'worn').sort(byWorn),
    inLaundry: items.filter((i) => i.laundry_status === 'in_laundry').sort((a, b) => a.updated_at.localeCompare(b.updated_at)),
  }
}

/**
 * Number of pieces to mention in the reminder, or 0 for no reminder. Worn
 * pieces don't count: not everything worn needs washing.
 */
export function reminderCount(items: readonly ClothingItem[], reminder: LaundryReminder): number {
  if (!reminder.enabled) return 0
  const n = items.filter((i) => i.laundry_status === 'in_laundry').length
  return n >= reminder.threshold ? n : 0
}
