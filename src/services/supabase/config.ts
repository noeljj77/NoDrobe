// Plain checks (no Zod) keep this module, which loads at startup, small.
export interface SupabaseConfig {
  url: string
  anonKey: string
}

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

  if (!isHttpUrl(url)) problems.push('VITE_SUPABASE_URL is not a valid http(s) URL')
  if (anonKey.length < 20) problems.push('VITE_SUPABASE_ANON_KEY looks too short')
  if (problems.length) return { ok: false, problems }
  // Guard against the most damaging mistake: a secret key in the browser bundle.
  if (/service_role|^sb_secret_/.test(anonKey) || decodeJwtRole(anonKey) === 'service_role') {
    return { ok: false, problems: ['VITE_SUPABASE_ANON_KEY contains a secret/service-role key. Use the anon or publishable key.'] }
  }
  return { ok: true, config: { url, anonKey } }
}

function isHttpUrl(value: string): boolean {
  try {
    const u = new URL(value)
    return (u.protocol === 'http:' || u.protocol === 'https:') && !!u.hostname
  } catch {
    return false
  }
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
