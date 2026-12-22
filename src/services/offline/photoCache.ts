import { idbClear, idbDelete, idbGet, idbGetAllKeys, idbPut, isOfflineStorageAvailable } from './db'

/**
 * Photo thumbnails kept on the device so the wardrobe still has pictures
 * offline. Full-size photos are never stored here. Storage paths are unique per
 * upload, so a cached thumbnail never goes stale; old ones are evicted when
 * the cache passes its size budget (least recently used first).
 *
 * The bytes are stored, not a Blob: Safari on iPhone can lose the file behind a Blob kept in
 * IndexedDB once the app is closed, leaving a copy that no longer opens.
 */
export const PHOTO_CACHE_BUDGET_BYTES = 100 * 1024 * 1024

interface CachedPhoto {
  bytes?: ArrayBuffer
  type?: string
  /** How copies were kept before 2026-12-15 (may not open any more on iPhone). */
  blob?: Blob
  size: number
  usedAt: number
}

export const isThumbnailPath = (path: string) => /-thumb\.[a-z]+$/.test(path)

// Object URLs are reused per path for the session (revoked when the cache is cleared).
const objectUrls = new Map<string, string>()

export async function getCachedPhotoUrl(path: string): Promise<string | null> {
  const existing = objectUrls.get(path)
  if (existing) return existing
  if (!isOfflineStorageAvailable()) return null
  try {
    const entry = await idbGet<CachedPhoto>('photos', path)
    if (!entry) return null
    // Note the use so eviction keeps photos that are still looked at (best effort).
    void idbPut('photos', { ...entry, usedAt: Date.now() }, path).catch(() => {})
    const blob = entry.bytes ? new Blob([entry.bytes], { type: entry.type }) : entry.blob
    if (!(blob instanceof Blob) || blob.size === 0) return null
    const url = URL.createObjectURL(blob)
    objectUrls.set(path, url)
    return url
  } catch {
    return null
  }
}

/** Download a thumbnail through its signed link, keep it, and return a local URL for it. */
export async function cacheThumbnail(path: string, signedUrl: string): Promise<string> {
  const response = await fetch(signedUrl)
  if (!response.ok) throw new Error(`Photo download failed (${response.status})`)
  const type = response.headers.get('content-type') ?? 'image/webp'
  const bytes = await response.arrayBuffer()
  await idbPut('photos', { bytes, type, size: bytes.byteLength, usedAt: Date.now() } satisfies CachedPhoto, path)
  // Adding up the whole cache is slow: only now and then.
  unchecked += bytes.byteLength
  if (unchecked > PRUNE_EVERY_BYTES) {
    unchecked = 0
    void prunePhotos()
  }
  const url = URL.createObjectURL(new Blob([bytes], { type }))
  objectUrls.set(path, url)
  return url
}

/** A kept copy that won't open: forget it, so the photo is downloaded again. */
export async function forgetCachedPhoto(path: string): Promise<void> {
  const url = objectUrls.get(path)
  if (url) URL.revokeObjectURL(url)
  objectUrls.delete(path)
  if (isOfflineStorageAvailable()) await idbDelete('photos', path).catch(() => {})
}

/** Each kept photo's size and last use, read one at a time so the photos aren't all in memory at once. */
async function listPhotos(): Promise<{ key: IDBValidKey; size: number; usedAt: number }[]> {
  const list = []
  for (const key of await idbGetAllKeys('photos')) {
    const entry = await idbGet<CachedPhoto>('photos', key as string)
    if (entry) list.push({ key, size: entry.size, usedAt: entry.usedAt })
  }
  return list
}

const PRUNE_EVERY_BYTES = 5 * 1024 * 1024
let unchecked = PRUNE_EVERY_BYTES // so the first photo of a session checks
let pruning = false
export async function prunePhotos(budget = PHOTO_CACHE_BUDGET_BYTES): Promise<void> {
  if (pruning) return
  pruning = true
  try {
    const entries = await listPhotos()
    let total = entries.reduce((t, e) => t + e.size, 0)
    if (total <= budget) return
    for (const { key, size } of entries.sort((a, b) => a.usedAt - b.usedAt)) {
      if (total <= budget * 0.9) break
      await idbDelete('photos', key)
      const url = objectUrls.get(String(key))
      if (url) URL.revokeObjectURL(url)
      objectUrls.delete(String(key))
      total -= size
    }
  } finally {
    pruning = false
  }
}

export async function photoCacheStats(): Promise<{ count: number; bytes: number }> {
  if (!isOfflineStorageAvailable()) return { count: 0, bytes: 0 }
  const entries = await listPhotos()
  return { count: entries.length, bytes: entries.reduce((t, e) => t + e.size, 0) }
}

export async function clearPhotoCache(): Promise<void> {
  for (const url of objectUrls.values()) URL.revokeObjectURL(url)
  objectUrls.clear()
  if (isOfflineStorageAvailable()) await idbClear('photos')
}
