import { useCallback } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSupabase } from '@/services/supabase/client'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { cacheThumbnail, forgetCachedPhoto, getCachedPhotoUrl, isThumbnailPath } from '@/services/offline/photoCache'
import { useKeepPhotosOffline } from '@/services/offline/prefs'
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


/**
 * A displayable URL for a private photo, offline-aware:
 * - a thumbnail kept on the device is used first (works offline);
 * - online, thumbnails are downloaded once and kept (if the user allows it),
 *   full-size photos are shown through a signed link and never stored;
 * - offline with nothing stored, the result is null (show a placeholder or a fallback).
 *
 * `recover()` is for when the image won't load: a kept copy that broke is dropped and fetched
 * again (once), and an expired link is renewed. It says whether another try is coming.
 */
/** Links already given a second chance this session, so a photo that really is broken isn't fetched forever. */
const retried = new Set<string>()

export function usePhotoUrl(path: string | null | undefined) {
  const online = useOnlineStatus()
  const keep = useKeepPhotosOffline()
  const client = useQueryClient()
  const queryKey = ['photo', path, online, keep]
  const query = useQuery({
    queryKey,
    queryFn: async () => {
      const local = await getCachedPhotoUrl(path!)
      if (local) return local
      if (!navigator.onLine) return null
      const signed = await getSignedUrl(path!)
      if (keep && isThumbnailPath(path!)) {
        try {
          return await cacheThumbnail(path!, signed)
        } catch {
          return signed
        }
      }
      return signed
    },
    enabled: !!path,
    staleTime: STALE_MS,
    gcTime: STALE_MS,
    retry: online ? 1 : 0,
    networkMode: 'always',
  })
  const url = query.data
  const recover = useCallback(() => {
    if (!path || !url || retried.has(url) || !navigator.onLine) return false
    retried.add(url)
    void (url.startsWith('blob:') ? forgetCachedPhoto(path) : Promise.resolve()).then(() =>
      client.resetQueries({ queryKey: ['photo', path] }),
    )
    return true
  }, [client, path, url])
  return Object.assign(query, { recover })
}
