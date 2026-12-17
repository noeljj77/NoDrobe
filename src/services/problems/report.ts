import { getSupabase, supabaseConfig } from '@/services/supabase/client'

/**
 * Problem reports: when something fails on the phone, a short note of where and what goes to
 * the owner's own `problem_reports` table, so it can be found without guessing. Only the screen
 * or step, the error's message and its code location: never photos, names or wardrobe contents.
 * Links and email addresses are stripped. Kept on the phone until it can be sent.
 */

export interface ProblemReport {
  area: string
  message: string
  detail: string | null
  app_version: string
  device: string
}

const QUEUE_KEY = 'nodrobe.problems'
const MAX_QUEUED = 20
const MAX_PER_SESSION = 30
const sent = new Set<string>()
let count = 0

/** Links lose their query (signed photo links carry a token), emails and long tokens go. */
export function scrub(text: string): string {
  return text
    .replace(/(https?:\/\/[^\s?#"')]+)[?#][^\s"')]*/g, '$1')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/\b(eyJ[\w-]+\.[\w-]+\.[\w-]+|[A-Za-z0-9_-]{40,})\b/g, '[token]')
}

const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)

function device(): string {
  if (typeof navigator === 'undefined') return ''
  const standalone = typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches
  const screen = typeof window !== 'undefined' ? `${window.innerWidth}×${window.innerHeight}` : ''
  return clip(`${navigator.userAgent} | ${standalone ? 'app' : 'browser'} | ${screen}`, 300)
}

/** Build a report from anything thrown, plus optional facts about the moment (sizes, a percentage). */
export function describeProblem(area: string, error: unknown, facts?: Record<string, unknown>): ProblemReport {
  const message = error instanceof Error ? error.message || error.name : typeof error === 'string' ? error : JSON.stringify(error) ?? 'Unknown error'
  const stack = error instanceof Error && error.stack ? error.stack : ''
  const extra = facts && Object.keys(facts).length ? JSON.stringify(facts) : ''
  const detail = [extra, stack].filter(Boolean).join('\n')
  return {
    area: clip(area, 80),
    message: clip(scrub(message), 500) || 'Unknown error',
    detail: detail ? clip(scrub(detail), 4000) : null,
    app_version: typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '',
    device: device(),
  }
}

/** Cancelled work and plain "you're offline" aren't problems. */
function worthReporting(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return false
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    const message = error instanceof Error ? error.message : String(error)
    if (/fetch|network|connection|offline/i.test(message)) return false
  }
  return true
}

function readQueue(): ProblemReport[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]')
    return Array.isArray(parsed) ? (parsed as ProblemReport[]) : []
  } catch {
    return []
  }
}

function writeQueue(queue: ProblemReport[]) {
  try {
    if (queue.length) localStorage.setItem(QUEUE_KEY, JSON.stringify(queue.slice(-MAX_QUEUED)))
    else localStorage.removeItem(QUEUE_KEY)
  } catch {
    /* storage full or blocked: the report is simply lost */
  }
}

let flushing: Promise<void> | null = null

/** Send whatever is waiting. Quietly keeps it if there's no connection or nobody is signed in. */
export function flushProblems(): Promise<void> {
  if (flushing) return flushing
  flushing = (async () => {
    const queue = readQueue()
    if (!queue.length || !supabaseConfig.ok || (typeof navigator !== 'undefined' && !navigator.onLine)) return
    const client = getSupabase()
    const { data } = await client.auth.getSession()
    if (!data.session) return
    const { error } = await client.from('problem_reports').insert(queue)
    if (!error) writeQueue(readQueue().slice(queue.length))
  })()
    .catch(() => {})
    .finally(() => {
      flushing = null
    })
  return flushing
}

/**
 * Note a problem. Never throws and never waits: reporting must not make anything worse.
 * The same problem is sent once per session, and at most 30 per session.
 */
export function reportProblem(area: string, error: unknown, facts?: Record<string, unknown>): void {
  try {
    if (!worthReporting(error)) return
    const report = describeProblem(area, error, facts)
    const key = `${report.area}|${report.message}`
    if (sent.has(key) || count >= MAX_PER_SESSION) return
    sent.add(key)
    count++
    writeQueue([...readQueue(), report])
    void flushProblems()
  } catch {
    /* never let reporting fail loudly */
  }
}

/** Catch what nothing else caught, and send anything left from earlier when back online. */
export function installProblemReporting(): void {
  window.addEventListener('error', (e) => reportProblem('uncaught', e.error ?? e.message, { source: e.filename ? scrub(e.filename) : undefined, line: e.lineno }))
  window.addEventListener('unhandledrejection', (e) => reportProblem('unhandled promise', e.reason))
  window.addEventListener('online', () => void flushProblems())
  void flushProblems()
}

/** For tests. */
export function resetProblemReporting(): void {
  sent.clear()
  count = 0
}
