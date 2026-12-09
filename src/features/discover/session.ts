import type { Recommendation, ReplaceTarget } from '@/services/recommendation/engine'

/** Discover's working state, kept in sessionStorage so it survives visiting an item and coming back. */
export interface DiscoverSession {
  rec: Recommendation | null
  failure: { message: string; missing: string[] } | null
  /** Keys shown since the page was opened; regenerate avoids them. */
  shown: string[]
  /** Item ids already offered per slot, so repeated swaps keep finding new pieces. */
  skip: Partial<Record<ReplaceTarget, string[]>>
  historyId: string | null
  wornToday: boolean
}

export const EMPTY_SESSION: DiscoverSession = { rec: null, failure: null, shown: [], skip: {}, historyId: null, wornToday: false }
export const SESSION_KEY = 'nodrobe.discover.session'

/** Hand a suggestion (e.g. today's outfit from Home) to the Discover screen. */
export function openInDiscover(rec: Recommendation) {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify({ ...EMPTY_SESSION, rec, shown: [rec.key] } satisfies DiscoverSession))
  } catch {
    /* Discover simply opens empty */
  }
}
