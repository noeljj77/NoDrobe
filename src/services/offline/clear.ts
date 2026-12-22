import { clearDrafts } from './drafts'
import { clearOutbox } from './outbox'
import { clearPhotoCache } from './photoCache'
import { forgetQueries } from './persist'

/** How the app looks and works on this device, not whose it is. */
const KEPT = new Set(['nodrobe.theme', 'nodrobe.offline.photos'])

/** Small notes in browser storage: the packed trip, today's outfit, suggestions, waiting problem reports. */
export function clearNotes() {
  for (const kind of ['localStorage', 'sessionStorage'] as const) {
    try {
      const store = window[kind]
      for (const key of Object.keys(store)) if (key.startsWith('nodrobe.') && !KEPT.has(key)) store.removeItem(key)
    } catch {
      // Storage is blocked, so nothing was kept there either.
    }
  }
}

/**
 * Remove everything NoDrobe keeps on this device for a user: saved data,
 * photo thumbnails, unfinished forms and changes not yet synced. Used on sign-out.
 */
export async function clearOfflineData(userId: string): Promise<void> {
  clearNotes()
  await Promise.allSettled([forgetQueries(userId), clearPhotoCache(), clearOutbox(userId), clearDrafts(userId)])
}
