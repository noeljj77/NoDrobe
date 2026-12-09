import { dehydrate, hydrate, type DehydratedState, type Query, type QueryClient } from '@tanstack/react-query'
import { idbDelete, idbGet, idbPut, isOfflineStorageAvailable } from './db'

/**
 * Which cached server data is kept on the device for offline reading.
 * Signed photo links (they expire) and one-off screens are deliberately left out.
 */
export const PERSISTED_ROOTS = ['clothing', 'categories', 'outfits', 'calendar', 'wishlist', 'settings', 'discover'] as const

/** Bump when the shape of cached data changes, so old caches are dropped instead of misread. */
export const CACHE_VERSION = 1
/** Cached data older than this is not restored. */
export const MAX_AGE_MS = 30 * 24 * 60 * 60_000

export interface PersistedCache {
  version: number
  savedAt: number
  state: DehydratedState
}

export function shouldPersist(query: Pick<Query, 'queryKey' | 'state'>): boolean {
  const root = query.queryKey[0]
  return query.state.status === 'success' && typeof root === 'string' && (PERSISTED_ROOTS as readonly string[]).includes(root)
}

export function snapshot(client: QueryClient, now = Date.now()): PersistedCache {
  return { version: CACHE_VERSION, savedAt: now, state: dehydrate(client, { shouldDehydrateQuery: shouldPersist }) }
}

/** Is a stored cache usable (right version, not too old)? */
export function isUsable(cache: PersistedCache | undefined, now = Date.now()): cache is PersistedCache {
  return !!cache && cache.version === CACHE_VERSION && now - cache.savedAt < MAX_AGE_MS
}

/**
 * Restore this user's saved data into the query cache. Newer data already in
 * memory always wins (hydrate keeps whichever was fetched more recently).
 * Returns when the data was saved, or null if there was nothing to restore.
 */
export async function restoreQueries(client: QueryClient, userId: string): Promise<number | null> {
  if (!isOfflineStorageAvailable()) return null
  try {
    const cache = await idbGet<PersistedCache>('queries', userId)
    if (!isUsable(cache)) {
      if (cache) await idbDelete('queries', userId)
      return null
    }
    hydrate(client, cache.state)
    return cache.savedAt
  } catch (e) {
    console.warn('Could not restore offline data', e)
    return null
  }
}

/**
 * Save the user's data whenever the cache settles (debounced), and straight
 * away when the app goes to the background (iOS may close it there).
 * Returns a stop function; stopping (sign-out) discards anything unsaved.
 */
export function startPersisting(client: QueryClient, userId: string, delayMs = 1000): () => void {
  if (!isOfflineStorageAvailable()) return () => {}
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopped = false
  const save = () => {
    timer = null
    if (stopped) return
    void idbPut('queries', snapshot(client), userId).catch((e) => console.warn('Could not save offline data', e))
  }
  const unsubscribe = client.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' && event.type !== 'removed') return
    if (!shouldPersist(event.query) && event.type !== 'removed') return
    if (timer) clearTimeout(timer)
    timer = setTimeout(save, delayMs)
  })
  // Save straight away when the app goes to the background or the page is
  // left (iOS may close the app there; a reload would drop a pending save).
  const flush = (event: Event) => {
    if ((event.type === 'pagehide' || document.visibilityState === 'hidden') && timer) {
      clearTimeout(timer)
      save()
    }
  }
  document.addEventListener('visibilitychange', flush)
  window.addEventListener('pagehide', flush)
  return () => {
    stopped = true
    unsubscribe()
    document.removeEventListener('visibilitychange', flush)
    window.removeEventListener('pagehide', flush)
    if (timer) clearTimeout(timer)
  }
}

export async function forgetQueries(userId: string): Promise<void> {
  if (isOfflineStorageAvailable()) await idbDelete('queries', userId)
}
