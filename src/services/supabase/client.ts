import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database'
import { readSupabaseConfig } from './config'

export const supabaseConfig = readSupabaseConfig(import.meta.env)

let client: SupabaseClient<Database> | null = null

/** The configured Supabase client. Throws if the app was built without Supabase settings. */
export function getSupabase(): SupabaseClient<Database> {
  if (!supabaseConfig.ok) {
    throw new Error(`Supabase is not configured: ${supabaseConfig.problems.join('; ')}`)
  }
  client ??= createClient<Database>(supabaseConfig.config.url, supabaseConfig.config.anonKey, {
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
      // Implicit flow: password-reset links opened in Safari still work even
      // when the request was made from the installed app (separate storage on iOS).
      flowType: 'implicit',
      storageKey: 'nodrobe.auth',
    },
  })
  return client
}

export type { Database }
