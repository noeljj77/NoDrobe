import { idbDelete, idbGet, idbGetAllKeys, idbPut, isOfflineStorageAvailable } from './db'

/**
 * Unfinished forms, kept on this device until they're saved or discarded,
 * so closing the app (or losing the connection) never loses what was typed.
 * Keys are "{userId}:{form}", e.g. "u1:item:new" or "u1:plan:abc".
 */
export interface DraftPhoto {
  full: Blob
  thumb: Blob
  width: number
  height: number
  colours: string[]
  original?: Blob
}

/** A photo chosen in a form: a bare photo (older drafts), or the plain photo with its cut-out. */
export type DraftPhotoChoice = DraftPhoto | { plain: DraftPhoto; cutout: DraftPhoto | null; useCutout: boolean }

export interface Draft<T> {
  values: T
  /** A processed photo chosen in the form, if any. */
  photo?: DraftPhotoChoice | null
  /** The optional back photo of a piece of clothing. */
  backPhoto?: DraftPhotoChoice | null
  savedAt: number
}

export const draftKey = (userId: string, form: string) => `${userId}:${form}`

export async function loadDraft<T>(key: string): Promise<Draft<T> | null> {
  if (!isOfflineStorageAvailable()) return null
  try {
    // iPhones sometimes leave storage hanging after the app was closed abruptly: open the form anyway.
    const tooLong = new Promise<undefined>((resolve) => setTimeout(resolve, 3000))
    return (await Promise.race([idbGet<Draft<T>>('drafts', key), tooLong])) ?? null
  } catch {
    return null
  }
}

export async function saveDraft<T>(key: string, draft: Omit<Draft<T>, 'savedAt'>): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  await idbPut('drafts', { ...draft, savedAt: Date.now() }, key).catch(() => {})
}

export async function deleteDraft(key: string): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  await idbDelete('drafts', key).catch(() => {})
}

export async function clearDrafts(userId: string): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  const keys = await idbGetAllKeys('drafts')
  await Promise.all(keys.filter((k) => String(k).startsWith(`${userId}:`)).map((k) => idbDelete('drafts', k)))
}
