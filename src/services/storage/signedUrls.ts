import { useQuery } from '@tanstack/react-query'
import { getSupabase } from '@/services/supabase/client'
import { PHOTO_BUCKET } from './paths'

/** Signed photo links last an hour; the app refreshes them after 50 minutes. */
export const SIGNED_URL_TTL_SECONDS = 60 * 60
const STALE_MS = 50 * 60 * 1000

/**
 * Batches every signed-URL request made in the same tick into one
 * createSignedUrls call, so a grid of 40 photos costs one request, not 40.
 */
let pending = new Map<string, { resolve: (url: string) => void; reject: (e: Error) => void }[]>()
let scheduled = false

async function flush() {
  const batch = pending
  pending = new Map()
  scheduled = false
  const paths = [...batch.keys()]
  try {
    const { data, error } = await getSupabase().storage.from(PHOTO_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)
    if (error) throw error
    const byPath = new Map(data.map((d) => [d.path, d]))
    for (const [path, waiters] of batch) {
      const entry = byPath.get(path)
      for (const w of waiters) {
        if (entry?.signedUrl) w.resolve(entry.signedUrl)
        else w.reject(new Error(entry?.error ?? 'Photo not found'))
      }
    }
  } catch (e) {
    const err = e instanceof Error ? e : new Error(String(e))
    for (const waiters of batch.values()) for (const w of waiters) w.reject(err)
  }
}

export function getSignedUrl(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const list = pending.get(path) ?? []
    list.push({ resolve, reject })
    pending.set(path, list)
    if (!scheduled) {
      scheduled = true
      queueMicrotask(() => void flush())
    }
  })
}

/** A short-lived URL for a private photo, or undefined while loading / when there is no photo. */
export function useSignedUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['signed-url', path],
    queryFn: () => getSignedUrl(path!),
    enabled: !!path,
    staleTime: STALE_MS,
    gcTime: STALE_MS,
    retry: 1,
  })
}
