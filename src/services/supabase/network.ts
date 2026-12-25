/** Network failures (vs. the server refusing): Chrome says "Failed to fetch", Safari "Load failed". */
export function isNetworkError(error: { message?: string } | null | undefined): boolean {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return true
  return !!error?.message && /failed to fetch|load failed|networkerror|network request failed|fetch failed/i.test(error.message)
}

/** What to tell the owner when a save fails: a lost connection in plain words, not "Failed to fetch". */
export function saveError(context: string, error: { message?: string } | null | undefined): Error {
  if (isNetworkError(error)) return new Error(`${context}. Check your connection and try again.`)
  return new Error(`${context}: ${error?.message ?? 'unknown error'}`)
}

/**
 * After a save failed: was it a lost connection? Then the save may have reached the server with
 * only the reply lost. Returns the record if it can be seen there, 'unknown' if it can't be told
 * (so nothing it may point to is deleted), or null if the server plainly refused.
 */
export async function savedAnyway<T>(error: { message?: string }, find: () => Promise<T | null>): Promise<T | 'unknown' | null> {
  if (!isNetworkError(error)) return null
  try {
    return (await find()) ?? 'unknown'
  } catch {
    return 'unknown'
  }
}
