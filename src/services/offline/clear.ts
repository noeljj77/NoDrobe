import { clearPhotoCache } from './photoCache'
import { forgetQueries } from './persist'

/**
 * Remove everything NoDrobe keeps on this device for a user: saved data and
 * photo thumbnails. Used on sign-out and from Settings.
 */
export async function clearOfflineData(userId: string): Promise<void> {
  await Promise.allSettled([forgetQueries(userId), clearPhotoCache()])
}
