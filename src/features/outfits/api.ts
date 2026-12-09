import { toDateKey } from '@/features/calendar/calendarGrid'
import { getSupabase } from '@/services/supabase/client'
import type { Json } from '@/types/database'
import type { OutfitFormValues } from './schema'
import type { Outfit, OutfitWithItems, Selection } from './types'

const SELECT = '*, outfit_items(clothing_item_id, item_role, position)'

function fail(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

export async function listOutfits(): Promise<OutfitWithItems[]> {
  const { data, error } = await getSupabase().from('outfits').select(SELECT).order('created_at', { ascending: false })
  fail(error, "Couldn't load your outfits")
  return data ?? []
}

export async function getOutfit(id: string): Promise<OutfitWithItems | null> {
  const { data, error } = await getSupabase().from('outfits').select(SELECT).eq('id', id).maybeSingle()
  fail(error, "Couldn't load this outfit")
  return data
}

/** Create (id null) or update an outfit and its pieces in one transaction. Returns the saved outfit. */
export async function saveOutfit(input: { id: string | null; values: OutfitFormValues; selection: Selection[] }): Promise<OutfitWithItems> {
  const { values } = input
  const { data: id, error } = await getSupabase().rpc('save_outfit', {
    // The generated type doesn't know the parameter accepts null (null = create).
    p_outfit_id: input.id as string,
    p_name: values.name.trim(),
    p_items: input.selection.map((s) => ({ item_id: s.itemId, role: s.role })) as Json,
    p_description: values.description.trim() || (null as unknown as string),
    p_occasion: values.occasion || (null as unknown as string),
    p_style: values.style || (null as unknown as string),
    p_tags: values.tags,
    p_is_favourite: values.is_favourite,
    p_rating: values.rating || (null as unknown as number),
  })
  fail(error, "Couldn't save this outfit")
  const saved = await getOutfit(id!)
  if (!saved) throw new Error("Couldn't load the saved outfit")
  return saved
}

export async function updateOutfit(id: string, patch: Partial<Pick<Outfit, 'is_favourite' | 'rating'>>): Promise<void> {
  const { error } = await getSupabase().from('outfits').update(patch).eq('id', id)
  fail(error, "Couldn't save changes")
}

/** Upcoming calendar plans for an outfit (they stay, without the outfit, if it is deleted). */
export async function countUpcomingPlans(outfitId: string): Promise<number> {
  const today = toDateKey(new Date())
  const { count, error } = await getSupabase()
    .from('outfit_calendar')
    .select('id', { count: 'exact', head: true })
    .eq('outfit_id', outfitId)
    .gte('scheduled_date', today)
  fail(error, "Couldn't check planned dates")
  return count ?? 0
}

export async function deleteOutfit(id: string): Promise<void> {
  const { error } = await getSupabase().from('outfits').delete().eq('id', id)
  fail(error, "Couldn't delete this outfit")
}

/** Log every piece as worn on a date and set them to Worn. Returns how many new wear records were made. */
/**
 * Log an outfit as worn. Pieces are set to Worn only for today: logging an
 * earlier day must not undo a wash that happened since.
 */
export async function markOutfitWorn(id: string, wornOn: string): Promise<number> {
  const today = toDateKey(new Date())
  const { data, error } = await getSupabase().rpc('mark_outfit_worn', { p_outfit_id: id, p_worn_on: wornOn, ...(wornOn === today ? { p_set_status: 'worn' as const } : {}) })
  fail(error, "Couldn't log this outfit")
  return data ?? 0
}

/** Distinct dates an outfit was worn, newest first. */
export async function getOutfitWearDates(outfitId: string): Promise<string[]> {
  const { data, error } = await getSupabase()
    .from('wear_history')
    .select('worn_on')
    .eq('outfit_id', outfitId)
    .order('worn_on', { ascending: false })
    .limit(1000)
  fail(error, "Couldn't load wear history")
  return [...new Set((data ?? []).map((r) => r.worn_on))]
}

/** Ids of the most recently worn outfits, newest first. */
export async function listRecentlyWornOutfitIds(limit = 8): Promise<string[]> {
  const { data, error } = await getSupabase()
    .from('wear_history')
    .select('outfit_id, worn_on')
    .not('outfit_id', 'is', null)
    .order('worn_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200)
  fail(error, "Couldn't load recently worn outfits")
  return [...new Set((data ?? []).map((r) => r.outfit_id!))].slice(0, limit)
}
