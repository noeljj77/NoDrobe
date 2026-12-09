import type { Json } from '@/types/database'
import { getSupabase } from '@/services/supabase/client'

function fail(error: { message: string } | null, context: string): void {
  if (error) throw new Error(`${context}: ${error.message}`)
}

/** One per-user setting from application_settings, or null if never set. */
export async function getSetting<T>(key: string): Promise<T | null> {
  const { data, error } = await getSupabase().from('application_settings').select('setting_value').eq('setting_key', key).maybeSingle()
  fail(error, "Couldn't load your settings")
  return (data?.setting_value as T | undefined) ?? null
}

/** Clients may only update setting_value, so this updates, and inserts the first time. */
export async function saveSetting(key: string, value: NonNullable<Json>): Promise<void> {
  const supabase = getSupabase()
  const { data, error } = await supabase.from('application_settings').update({ setting_value: value }).eq('setting_key', key).select('setting_key')
  fail(error, "Couldn't save this setting")
  if (data && data.length > 0) return
  const { error: insertError } = await supabase.from('application_settings').insert({ setting_key: key, setting_value: value })
  fail(insertError, "Couldn't save this setting")
}
