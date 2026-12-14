import { getSupabase } from '@/services/supabase/client'
import { OfflineError, type ApplyResult, type Applier, type FieldChange, type OutboxChange } from '@/services/offline/outbox'

/** Network failures (vs. the server refusing): Chrome says "Failed to fetch", Safari "Load failed". */
export function isNetworkError(error: { message?: string } | null | undefined): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  return !!error?.message && /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(error.message)
}

function check(error: { message: string; code?: string } | null, context: string): void {
  if (!error) return
  if (isNetworkError(error)) throw new OfflineError()
  throw new Error(`${context}: ${error.message}`)
}

type FieldValue = FieldChange['to']

async function readField(change: FieldChange): Promise<{ exists: boolean; value: FieldValue }> {
  // The select string is built from a fixed set of column names.
  const { data, error } = await getSupabase()
    .from(change.table)
    .select(change.field as 'is_favourite')
    .eq('id', change.id)
    .maybeSingle()
  check(error, `Couldn't check ${change.label}`)
  if (!data) return { exists: false, value: null }
  return { exists: true, value: (data as Record<string, FieldValue>)[change.field] ?? null }
}

/**
 * Set a field only if it still holds the value this device started from
 * (compare-and-set), so a change made elsewhere is never silently replaced.
 */
async function applyField(change: FieldChange, force: boolean): Promise<ApplyResult> {
  const supabase = getSupabase()
  for (let attempt = 0; attempt < 2; attempt++) {
    const current = await readField(change)
    if (!current.exists) return { status: 'failed', error: `${change.label} was deleted, so this change can't be saved.` }
    if (current.value === change.to) return { status: 'done' }
    if (current.value !== change.from && !force) return { status: 'conflict', serverValue: current.value }

    let query = supabase
      .from(change.table)
      .update({ [change.field]: change.to } as never)
      .eq('id', change.id)
    if (!force) query = change.from === null ? query.is(change.field as never, null) : query.eq(change.field as never, change.from as never)
    const { data, error } = await query.select('id')
    check(error, `Couldn't save ${change.label}`)
    if ((data ?? []).length > 0) return { status: 'done' }
    // Someone changed it between the read and the write: look again.
  }
  const latest = await readField(change)
  return latest.value === change.to ? { status: 'done' } : { status: 'conflict', serverValue: latest.value }
}

async function applyWear(change: Exclude<OutboxChange, FieldChange>): Promise<ApplyResult> {
  const supabase = getSupabase()
  if (change.kind === 'unwear') {
    const { error } = await supabase.from('wear_history').delete().eq('worn_on', change.wornOn).in('clothing_item_id', change.itemIds)
    if (error && isNetworkError(error)) throw new OfflineError()
    return error ? { status: 'failed', error: `Couldn't undo wearing ${change.label}: ${error.message}` } : { status: 'done' }
  }
  const status = change.setStatus ? { p_set_status: change.setStatus } : {}
  const { error } =
    change.kind === 'wear-items'
      ? await supabase.rpc('mark_items_worn', { p_item_ids: change.itemIds, p_worn_on: change.wornOn, ...status })
      : await supabase.rpc('mark_outfit_worn', { p_outfit_id: change.outfitId, p_worn_on: change.wornOn, ...status })
  if (error && isNetworkError(error)) throw new OfflineError()
  // Logging a wear twice is harmless (one row per piece per day), so the only failure is a real refusal.
  if (error) return { status: 'failed', error: `Couldn't log ${change.label} as worn: ${error.message}` }
  return { status: 'done' }
}

/** Send one queued change to Supabase. */
export const applyChange: Applier = async (change, { force }) => {
  const { data } = await getSupabase().auth.getSession()
  if (!data.session) throw new OfflineError('Signed out')
  return change.kind === 'field' ? applyField(change, force) : applyWear(change)
}
