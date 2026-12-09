import { clearDrafts } from './drafts'
import { clearOutbox } from './outbox'
import { clearPhotoCache } from './photoCache'
import { forgetQueries } from './persist'

/**
 * Remove everything NoDrobe keeps on this device for a user: saved data,
 * photo thumbnails, unfinished forms and changes not yet synced. Used on sign-out.
 */
export async function clearOfflineData(userId: string): Promise<void> {
  await Promise.allSettled([forgetQueries(userId), clearPhotoCache(), clearOutbox(userId), clearDrafts(userId)])
}
