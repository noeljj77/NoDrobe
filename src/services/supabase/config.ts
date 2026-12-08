import { z } from 'zod'

const configSchema = z.object({
  url: z.url({ protocol: /^https?$/ }),
  anonKey: z.string().min(20),
})

export type SupabaseConfig = z.infer<typeof configSchema>

export type ConfigResult =
  | { ok: true; config: SupabaseConfig }
  | { ok: false; problems: string[] }

/**
 * Validate the public Supabase settings. Pure so it can be unit tested; the
 * app shows a setup screen instead of crashing when they are missing.
 */
export function readSupabaseConfig(env: { VITE_SUPABASE_URL?: string; VITE_SUPABASE_ANON_KEY?: string }): ConfigResult {
  const url = env.VITE_SUPABASE_URL?.trim() ?? ''
  const anonKey = env.VITE_SUPABASE_ANON_KEY?.trim() ?? ''
  const problems: string[] = []
  if (!url) problems.push('VITE_SUPABASE_URL is not set')
  if (!anonKey) problems.push('VITE_SUPABASE_ANON_KEY is not set')
  if (problems.length) return { ok: false, problems }

  const parsed = configSchema.safeParse({ url, anonKey })
  if (!parsed.success) {
    return {
      ok: false,
      problems: parsed.error.issues.map((i) =>
        i.path[0] === 'url' ? 'VITE_SUPABASE_URL is not a valid http(s) URL' : 'VITE_SUPABASE_ANON_KEY looks too short',
      ),
    }
  }
  // Guard against the most damaging mistake: a secret key in the browser bundle.
  if (/service_role|^sb_secret_/.test(anonKey) || decodeJwtRole(anonKey) === 'service_role') {
    return { ok: false, problems: ['VITE_SUPABASE_ANON_KEY contains a secret/service-role key. Use the anon or publishable key.'] }
  }
  return { ok: true, config: parsed.data }
}

function decodeJwtRole(token: string): string | undefined {
  const payload = token.split('.')[1]
  if (!payload) return undefined
  try {
    const json = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))) as { role?: unknown }
    return typeof json.role === 'string' ? json.role : undefined
  } catch {
    return undefined
  }
}
