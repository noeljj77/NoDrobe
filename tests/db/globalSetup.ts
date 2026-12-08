import { execSync } from 'node:child_process'

/**
 * Reads the local Supabase stack's URL and keys (`supabase status -o env`).
 * These are the fixed, well-known local development keys, never production ones.
 */
export default function setup() {
  let output: string
  try {
    output = execSync('npx supabase status -o env', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
  } catch {
    throw new Error('Local Supabase is not running. Start it with `npx supabase start`, then run `npm run test:db`.')
  }
  const env = Object.fromEntries(
    output
      .split(/\r?\n/)
      .map((line) => line.match(/^([A-Z_]+)="?(.*?)"?$/))
      .filter((m): m is RegExpMatchArray => !!m)
      .map((m) => [m[1], m[2]]),
  )
  const url = env.API_URL
  const anon = env.ANON_KEY ?? env.PUBLISHABLE_KEY
  const service = env.SERVICE_ROLE_KEY ?? env.SECRET_KEY
  if (!url || !anon || !service) throw new Error('Could not read local Supabase URL/keys from `supabase status`.')
  if (!/^http:\/\/(127\.0\.0\.1|localhost)/.test(url)) throw new Error(`Refusing to run DB tests against non-local URL ${url}`)
  process.env.TEST_SUPABASE_URL = url
  process.env.TEST_SUPABASE_ANON_KEY = anon
  process.env.TEST_SUPABASE_SERVICE_KEY = service
}
