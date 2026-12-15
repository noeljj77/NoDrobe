import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { idbClear, idbGet, idbPut, resetDbConnection } from './db'
import { CACHE_VERSION, MAX_AGE_MS, restoreQueries, snapshot, startPersisting, type PersistedCache } from './persist'
import { cacheThumbnail, clearPhotoCache, forgetCachedPhoto, getCachedPhotoUrl, isThumbnailPath, photoCacheStats, prunePhotos } from './photoCache'
import { clearOfflineData } from './clear'

afterEach(async () => {
  await Promise.all([idbClear('queries'), idbClear('photos'), idbClear('outbox')])
  resetDbConnection()
})

function clientWith(entries: [unknown[], unknown][]) {
  const client = new QueryClient()
  for (const [key, data] of entries) client.setQueryData(key, data)
  return client
}

describe('saving query data for offline use', () => {
  it('keeps wardrobe data and leaves out signed photo links', () => {
    const client = clientWith([
      [['clothing', 'list'], [{ id: 'a' }]],
      [['outfits', 'list'], []],
      [['signed-url', 'u/items/a/x.webp'], 'https://signed'],
      [['photo', 'u/items/a/x.webp', true, true], 'blob:x'],
    ])
    const keys = snapshot(client).state.queries.map((q) => q.queryKey[0])
    expect(keys.sort()).toEqual(['clothing', 'outfits'])
  })

  it('restores per user, and only recent caches of the current version', async () => {
    await idbPut('queries', snapshot(clientWith([[['clothing', 'list'], [{ id: 'mine' }]]])), 'alice')
    const fresh = new QueryClient()
    expect(await restoreQueries(fresh, 'alice')).toEqual(expect.any(Number))
    expect(fresh.getQueryData(['clothing', 'list'])).toEqual([{ id: 'mine' }])

    // Another user on the same device gets nothing of Alice's
    const other = new QueryClient()
    expect(await restoreQueries(other, 'bob')).toBeNull()
    expect(other.getQueryData(['clothing', 'list'])).toBeUndefined()

    // Old or outdated caches are dropped
    const old: PersistedCache = { ...snapshot(clientWith([[['clothing', 'list'], []]])), savedAt: Date.now() - MAX_AGE_MS - 1 }
    await idbPut('queries', old, 'carol')
    expect(await restoreQueries(new QueryClient(), 'carol')).toBeNull()
    expect(await idbGet('queries', 'carol')).toBeUndefined()
    await idbPut('queries', { ...snapshot(new QueryClient()), version: CACHE_VERSION + 1 }, 'dave')
    expect(await restoreQueries(new QueryClient(), 'dave')).toBeNull()
  })

  it('never replaces newer data in memory with an older saved copy', async () => {
    const saved = clientWith([[['clothing', 'list'], [{ id: 'old' }]]])
    await idbPut('queries', { ...snapshot(saved), savedAt: Date.now() }, 'alice')
    await new Promise((r) => setTimeout(r, 5))
    const live = clientWith([[['clothing', 'list'], [{ id: 'new' }]]])
    await restoreQueries(live, 'alice')
    expect(live.getQueryData(['clothing', 'list'])).toEqual([{ id: 'new' }])
  })

  it('saves after changes settle and stops on sign-out', async () => {
    vi.useFakeTimers()
    const client = new QueryClient()
    const stop = startPersisting(client, 'alice', 50)
    client.setQueryData(['wishlist', 'list'], [{ id: 'w' }])
    await vi.advanceTimersByTimeAsync(60)
    vi.useRealTimers()
    await vi.waitFor(async () => expect((await idbGet<PersistedCache>('queries', 'alice'))?.state.queries).toHaveLength(1))
    stop()
    await clearOfflineData('alice')
    expect(await idbGet('queries', 'alice')).toBeUndefined()
  })
})

describe('offline photo thumbnails', () => {
  it('recognises thumbnails', () => {
    expect(isThumbnailPath('u/items/i/ab12cd34-thumb.webp')).toBe(true)
    expect(isThumbnailPath('u/items/i/ab12cd34.webp')).toBe(false)
  })

  it('evicts least recently used thumbnails over budget, and clears', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:local')
    URL.revokeObjectURL = vi.fn()
    const put = (path: string, size: number, usedAt: number) => idbPut('photos', { bytes: new ArrayBuffer(size), type: 'image/webp', size, usedAt }, path)
    await put('a-thumb.webp', 400, 1)
    await put('b-thumb.webp', 400, 3)
    await put('c-thumb.webp', 400, 2)
    await prunePhotos(1000)
    expect(await photoCacheStats()).toEqual({ count: 2, bytes: 800 })
    expect(await getCachedPhotoUrl('a-thumb.webp')).toBeNull()
    expect(await getCachedPhotoUrl('b-thumb.webp')).toBe('blob:local')
    await clearPhotoCache()
    expect(await photoCacheStats()).toEqual({ count: 0, bytes: 0 })
  })

  it('stores bytes rather than a Blob, and forgets a copy that is empty or broken', async () => {
    URL.createObjectURL = vi.fn(() => 'blob:local')
    URL.revokeObjectURL = vi.fn()
    globalThis.fetch = vi.fn(async () => new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/webp' } }))
    expect(await cacheThumbnail('d-thumb.webp', 'https://signed')).toBe('blob:local')
    const saved = await idbGet<{ bytes: ArrayBuffer; blob?: Blob }>('photos', 'd-thumb.webp')
    expect(saved?.bytes.byteLength).toBe(3)
    expect(saved?.blob).toBeUndefined()

    // An older copy whose file is gone reads as empty: treated as not kept
    await idbPut('photos', { blob: new Blob([]), size: 900, usedAt: 1 }, 'e-thumb.webp')
    expect(await getCachedPhotoUrl('e-thumb.webp')).toBeNull()

    await forgetCachedPhoto('d-thumb.webp')
    expect(await idbGet('photos', 'd-thumb.webp')).toBeUndefined()
  })
})
