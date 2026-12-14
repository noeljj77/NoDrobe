import type { OutfitWithItems } from '@/features/outfits/types'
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

/** "Today", "Tomorrow", "Yesterday", otherwise "Fri 12 Dec" (with the year if it isn't this year). */
export function formatDayLabel(key: string, today: string): string {
  const day = Date.UTC(+key.slice(0, 4), +key.slice(5, 7) - 1, +key.slice(8, 10))
  const now = Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1, +today.slice(8, 10))
  const diff = Math.round((day - now) / 86_400_000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const d = new Date(day)
  const opts: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }
  if (key.slice(0, 4) !== today.slice(0, 4)) opts.year = 'numeric'
  return new Intl.DateTimeFormat('en-GB', opts).format(d).replace(',', '')
}

/** What a plan is called: its outfit, or the event when no outfit is chosen. */
export function planTitle(plan: Plan, outfit: OutfitWithItems | undefined): string {
  if (outfit) return outfit.name
  if (plan.outfit_id) return 'Outfit deleted'
  return plan.event_name ?? 'Plan'
}

/** For sentences: "today", "tomorrow", "yesterday" or "on Fri 12 Dec". */
export function dayPhrase(key: string, today: string): string {
  const label = formatDayLabel(key, today)
  return ['Today', 'Tomorrow', 'Yesterday'].includes(label) ? label.toLowerCase() : `on ${label}`
}

/** "College · Party" style detail line, without repeating an event named like its outfit or occasion. */
export function planMeta(plan: Pick<Plan, 'event_name' | 'occasion'>, outfitName: string | undefined, occasionLabel: string | null, prefix?: string): string {
  const event = outfitName && plan.event_name?.trim().toLowerCase() !== outfitName.trim().toLowerCase() ? plan.event_name : null
  const occasion = occasionLabel && occasionLabel.toLowerCase() !== event?.trim().toLowerCase() ? occasionLabel : null
  return [prefix, event, occasion].filter(Boolean).join(' · ')
}
