import type { Plan, PlanValues, WearRow } from './types'

export type PlanConflict = { kind: 'duplicate'; plan: Plan } | { kind: 'busy'; plans: Plan[] } | null

/**
 * Planning the same outfit twice on one day is blocked (the database enforces
 * it too). Another plan that day is allowed, but the user is told.
 */
export function findConflict(plans: readonly Plan[], target: { date: string; outfitId: string | null; ignoreId?: string | null }): PlanConflict {
  const sameDay = plans.filter((p) => p.scheduled_date === target.date && p.id !== target.ignoreId)
  const duplicate = target.outfitId ? sameDay.find((p) => p.outfit_id === target.outfitId) : undefined
  if (duplicate) return { kind: 'duplicate', plan: duplicate }
  return sameDay.length ? { kind: 'busy', plans: sameDay } : null
}

export interface DayInfo {
  plans: Plan[]
  /** Outfits logged as worn that day. */
  wornOutfitIds: string[]
  /** Every piece logged as worn that day. */
  wornItemIds: string[]
}

const EMPTY_DAY: DayInfo = { plans: [], wornOutfitIds: [], wornItemIds: [] }
export const emptyDay = (): DayInfo => ({ plans: [], wornOutfitIds: [], wornItemIds: [] })

export function summariseDays(plans: readonly Plan[], wear: readonly WearRow[]): Map<string, DayInfo> {
  const days = new Map<string, DayInfo>()
  const day = (key: string) => {
    let d = days.get(key)
    if (!d) days.set(key, (d = emptyDay()))
    return d
  }
  for (const p of [...plans].sort((a, b) => a.created_at.localeCompare(b.created_at))) day(p.scheduled_date).plans.push(p)
  for (const w of wear) {
    const d = day(w.worn_on)
    if (!d.wornItemIds.includes(w.clothing_item_id)) d.wornItemIds.push(w.clothing_item_id)
    if (w.outfit_id && !d.wornOutfitIds.includes(w.outfit_id)) d.wornOutfitIds.push(w.outfit_id)
  }
  return days
}

export const dayOf = (days: ReadonlyMap<string, DayInfo>, key: string): DayInfo => days.get(key) ?? EMPTY_DAY

/** Upcoming (today onwards, soonest first) and past (most recent first). */
export function splitPlans(plans: readonly Plan[], today: string): { upcoming: Plan[]; past: Plan[] } {
  const byDate = (a: Plan, b: Plan) => a.scheduled_date.localeCompare(b.scheduled_date) || a.created_at.localeCompare(b.created_at)
  return {
    upcoming: plans.filter((p) => p.scheduled_date >= today).sort(byDate),
    past: plans.filter((p) => p.scheduled_date < today).sort((a, b) => byDate(b, a)),
  }
}

/** Can this plan be logged as worn? Only once its day has come, and only with an outfit. */
export function canWearPlan(plan: Pick<Plan, 'scheduled_date' | 'outfit_id'>, today: string): boolean {
  return !!plan.outfit_id && plan.scheduled_date <= today
}

export const EMPTY_PLAN: PlanValues = { date: '', outfitId: null, eventName: '', occasion: '', notes: '' }

export function planToValues(plan: Plan): PlanValues {
  return {
    date: plan.scheduled_date,
    outfitId: plan.outfit_id,
    eventName: plan.event_name ?? '',
    occasion: plan.occasion ?? '',
    notes: plan.notes ?? '',
  }
}

export interface PlanErrors {
  date?: string
  plan?: string
  eventName?: string
  notes?: string
}

/** A plan needs a date and either an outfit or an event name. */
export function validatePlan(v: PlanValues): PlanErrors {
  const errors: PlanErrors = {}
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) errors.date = 'Choose a date'
  if (!v.outfitId && !v.eventName.trim()) errors.plan = 'Choose an outfit or name the event'
  if (v.eventName.trim().length > 80) errors.eventName = 'Keep it under 80 characters'
  if (v.notes.length > 1000) errors.notes = 'Keep notes under 1000 characters'
  return errors
}
