import type { Database } from '@/types/database'

export type Plan = Database['public']['Tables']['outfit_calendar']['Row']

export interface PlanValues {
  /** yyyy-MM-dd */
  date: string
  outfitId: string | null
  eventName: string
  occasion: string
  notes: string
}

/** One wear_history row, trimmed to what screens need. */
export interface WearRow {
  clothing_item_id: string
  outfit_id: string | null
  worn_on: string
}
