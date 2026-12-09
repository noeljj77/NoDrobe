import { useSyncExternalStore } from 'react'

/** Device-level offline preference (not synced): keep photo thumbnails for offline use. */
const KEY = 'nodrobe.offline.photos'
const listeners = new Set<() => void>()

export function keepPhotosOffline(): boolean {
  try {
    return localStorage.getItem(KEY) !== 'off'
  } catch {
    return true
  }
}

export function setKeepPhotosOffline(on: boolean) {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // Private mode: the preference just won't stick.
  }
  for (const l of listeners) l()
}

export function useKeepPhotosOffline(): boolean {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    keepPhotosOffline,
    () => true,
  )
}
