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
  /** The id a new record is saved under: kept, so saving again after a reload can't add it twice. */
  saveId?: string
  /** It was being saved when last heard of, so it may be on the server already. */
  sent?: boolean
  savedAt: number
}

export const draftKey = (userId: string, form: string) => `${userId}:${form}`

/**
 * Photos are kept as bytes, not Blobs: on iPhone, Safari can lose the file behind a Blob kept in
 * IndexedDB once the app is closed, and a restored draft's photo then can't be shown or uploaded.
 */
interface StoredBytes {
  __bytes: ArrayBuffer
  type: string
}
// (Checked by tag, not instanceof: a cloned buffer can come from another realm.)
const isStoredBytes = (v: unknown): v is StoredBytes =>
  !!v && typeof v === 'object' && Object.prototype.toString.call((v as StoredBytes).__bytes) === '[object ArrayBuffer]'
const isPlain = (v: unknown): v is Record<string, unknown> => Object.prototype.toString.call(v) === '[object Object]'
/** The same photo is saved again with every keystroke: read its bytes once. */
const bytesOf = new WeakMap<Blob, Promise<ArrayBuffer>>()

async function toStorable(value: unknown): Promise<unknown> {
  if (value instanceof Blob) {
    let bytes = bytesOf.get(value)
    if (!bytes) bytesOf.set(value, (bytes = value.arrayBuffer()))
    return { __bytes: await bytes, type: value.type } satisfies StoredBytes
  }
  if (Array.isArray(value)) return Promise.all(value.map(toStorable))
  if (isPlain(value)) return Object.fromEntries(await Promise.all(Object.entries(value).map(async ([k, v]) => [k, await toStorable(v)])))
  return value
}

function fromStorable(value: unknown): unknown {
  if (isStoredBytes(value)) return new Blob([value.__bytes], { type: value.type })
  if (Array.isArray(value)) return value.map(fromStorable)
  if (isPlain(value)) return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, fromStorable(v)]))
  return value
}

export async function loadDraft<T>(key: string): Promise<Draft<T> | null> {
  if (!isOfflineStorageAvailable()) return null
  try {
    // iPhones sometimes leave storage hanging after the app was closed abruptly: open the form anyway.
    const tooLong = new Promise<undefined>((resolve) => setTimeout(resolve, 3000))
    const stored = await Promise.race([idbGet<Draft<T>>('drafts', key), tooLong])
    return stored ? (fromStorable(stored) as Draft<T>) : null
  } catch {
    return null
  }
}

export async function saveDraft<T>(key: string, draft: Omit<Draft<T>, 'savedAt'>): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  try {
    await idbPut('drafts', await toStorable({ ...draft, savedAt: Date.now() }), key)
  } catch {
    /* a draft is a convenience: never let it break the form */
  }
}

export async function deleteDraft(key: string): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  await idbDelete('drafts', key).catch(() => {})
}

/** Keys of the drafts that start with `prefix`, oldest first by key. */
export async function draftKeys(prefix: string): Promise<string[]> {
  if (!isOfflineStorageAvailable()) return []
  try {
    return (await idbGetAllKeys('drafts')).map(String).filter((k) => k.startsWith(prefix)).sort()
  } catch {
    return []
  }
}

export async function clearDrafts(userId: string): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  const keys = await idbGetAllKeys('drafts')
  await Promise.all(keys.filter((k) => String(k).startsWith(`${userId}:`)).map((k) => idbDelete('drafts', k)))
}
