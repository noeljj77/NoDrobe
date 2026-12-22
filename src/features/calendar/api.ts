import { allRows } from '@/services/supabase/allRows'
import { getSupabase } from '@/services/supabase/client'
import type { Plan, PlanValues, WearRow } from './types'

function fail(error: { message: string; code?: string } | null, context: string): void {
  if (!error) return
  if (error.code === '23505') throw new Error('This outfit is already planned for that day.')
  throw new Error(`${context}: ${error.message}`)
}

const row = (v: PlanValues) => ({
  scheduled_date: v.date,
  outfit_id: v.outfitId,
  event_name: v.eventName.trim() || null,
  occasion: v.occasion || null,
  notes: v.notes.trim() || null,
})

/** Plans with scheduled_date in [from, to] (inclusive, yyyy-MM-dd). */
export async function listPlansBetween(from: string, to: string): Promise<Plan[]> {
  const { data, error } = await getSupabase()
    .from('outfit_calendar')
    .select('*')
    .gte('scheduled_date', from)
    .lte('scheduled_date', to)
    .order('scheduled_date')
    .order('created_at')
  fail(error, "Couldn't load your plans")
  return data ?? []
}

export async function listUpcomingPlans(today: string, limit = 30): Promise<Plan[]> {
  const { data, error } = await getSupabase().from('outfit_calendar').select('*').gte('scheduled_date', today).order('scheduled_date').order('created_at').limit(limit)
  fail(error, "Couldn't load upcoming plans")
  return data ?? []
}

export async function listPastPlans(today: string, limit = 30): Promise<Plan[]> {
  const { data, error } = await getSupabase().from('outfit_calendar').select('*').lt('scheduled_date', today).order('scheduled_date', { ascending: false }).order('created_at', { ascending: false }).limit(limit)
  fail(error, "Couldn't load past plans")
  return data ?? []
}

export async function getPlan(id: string): Promise<Plan | null> {
  const { data, error } = await getSupabase().from('outfit_calendar').select('*').eq('id', id).maybeSingle()
  fail(error, "Couldn't load this plan")
  return data
}

export async function createPlan(values: PlanValues): Promise<Plan> {
  const { data, error } = await getSupabase().from('outfit_calendar').insert(row(values)).select().single()
  fail(error, "Couldn't save this plan")
  return data!
}

export async function updatePlan(id: string, values: PlanValues): Promise<Plan> {
  const { data, error } = await getSupabase().from('outfit_calendar').update(row(values)).eq('id', id).select().single()
  fail(error, "Couldn't update this plan")
  return data!
}

export async function deletePlan(id: string): Promise<void> {
  const { error } = await getSupabase().from('outfit_calendar').delete().eq('id', id)
  fail(error, "Couldn't remove this plan")
}

export async function listWearBetween(from: string, to: string): Promise<WearRow[]> {
  return allRows(
    (first, last) =>
      getSupabase()
        .from('wear_history')
        .select('clothing_item_id, outfit_id, worn_on')
        .gte('worn_on', from)
        .lte('worn_on', to)
        .order('worn_on')
        .order('id')
        .range(first, last),
    "Couldn't load what you wore",
  )
}

/** Remove pieces from one day's wear history (counts and last-worn dates are recomputed by the database). */
export async function removeWear(itemIds: string[], wornOn: string): Promise<void> {
  const { error } = await getSupabase().from('wear_history').delete().eq('worn_on', wornOn).in('clothing_item_id', itemIds)
  fail(error, "Couldn't update your wear history")
}
