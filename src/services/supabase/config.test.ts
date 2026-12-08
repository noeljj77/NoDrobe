import { describe, expect, it } from 'vitest'
import { readSupabaseConfig } from './config'

const ANON_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
  btoa(JSON.stringify({ role: 'anon', iss: 'supabase' })).replace(/=+$/, '') +
  '.signature'
const SERVICE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.' +
  btoa(JSON.stringify({ role: 'service_role', iss: 'supabase' })).replace(/=+$/, '') +
  '.signature'

describe('readSupabaseConfig', () => {
  it('reports both missing variables', () => {
    const r = readSupabaseConfig({})
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.problems).toHaveLength(2)
  })

  it('accepts a URL with an anon JWT or publishable key', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: ANON_JWT }).ok).toBe(true)
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'http://127.0.0.1:55321', VITE_SUPABASE_ANON_KEY: 'sb_publishable_abcdefghijklmnopqrstuv' }).ok,
    ).toBe(true)
  })

  it('rejects an invalid URL', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: 'not a url', VITE_SUPABASE_ANON_KEY: ANON_JWT })
    expect(r.ok).toBe(false)
  })

  it('refuses a service-role or secret key', () => {
    expect(readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: SERVICE_JWT }).ok).toBe(false)
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'https://abc.supabase.co', VITE_SUPABASE_ANON_KEY: 'sb_secret_abcdefghijklmnopqrstuvwxyz' }).ok,
    ).toBe(false)
  })
})
