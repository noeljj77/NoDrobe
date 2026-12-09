import { getSupabase } from '@/services/supabase/client'

function fail(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

export interface RecommendationRow {
  id: string
  combination_key: string
  item_ids: string[]
  recommendation_mode: string
  score: number | null
  generated_at: string
  saved_outfit_id: string | null
}

/** Recent suggestions, newest first (used to avoid repeats and for the history list). */
export async function listRecommendationHistory(limit = 60): Promise<RecommendationRow[]> {
  const { data, error } = await getSupabase()
    .from('recommendation_history')
    .select('id, combination_key, item_ids, recommendation_mode, score, generated_at, saved_outfit_id')
    .order('generated_at', { ascending: false })
    .limit(limit)
  fail(error, "Couldn't load suggestion history")
  return data ?? []
}

export async function logRecommendation(input: { key: string; itemIds: string[]; mode: string; score: number }): Promise<string> {
  const { data, error } = await getSupabase()
    .from('recommendation_history')
    .insert({ combination_key: input.key, item_ids: input.itemIds, recommendation_mode: input.mode, score: input.score })
    .select('id')
    .single()
  fail(error, "Couldn't record this suggestion")
  return data!.id
}

export async function linkRecommendationToOutfit(historyId: string, outfitId: string): Promise<void> {
  const { error } = await getSupabase().from('recommendation_history').update({ saved_outfit_id: outfitId }).eq('id', historyId)
  fail(error, "Couldn't link the saved outfit")
}

export async function clearRecommendationHistory(): Promise<void> {
  // RLS limits this to the signed-in user's rows; the filter just satisfies "no unfiltered delete".
  const { error } = await getSupabase().from('recommendation_history').delete().not('id', 'is', null)
  fail(error, "Couldn't clear suggestion history")
}

/** Log every piece as worn today (for a suggestion that hasn't been saved). */
export async function markItemsWorn(itemIds: string[], wornOn: string): Promise<number> {
  const { data, error } = await getSupabase().rpc('mark_items_worn', { p_item_ids: itemIds, p_worn_on: wornOn, p_set_status: 'worn' })
  fail(error, "Couldn't log this wear")
  return data ?? 0
}
