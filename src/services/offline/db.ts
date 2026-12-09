/**
 * A small promise wrapper over IndexedDB for NoDrobe's offline data.
 *
 * Stores:
 * - `queries`: one dehydrated query cache per user (key: user id)
 * - `outbox`:  changes made offline, waiting to sync (key: entry id, index: userId)
 * - `photos`:  photo thumbnails kept for offline use (key: storage path, which is unique per upload)
 * - `drafts`:  unfinished forms, including a chosen photo (key: "{userId}:{form}")
 */
const DB_NAME = 'nodrobe'
const DB_VERSION = 2

export type StoreName = 'queries' | 'outbox' | 'photos' | 'drafts'

let opening: Promise<IDBDatabase> | null = null

export function isOfflineStorageAvailable(): boolean {
  return typeof indexedDB !== 'undefined'
}

function open(): Promise<IDBDatabase> {
  if (opening) return opening
  opening = new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains('queries')) db.createObjectStore('queries')
      if (!db.objectStoreNames.contains('outbox')) db.createObjectStore('outbox', { keyPath: 'id' }).createIndex('userId', 'userId')
      if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos')
      if (!db.objectStoreNames.contains('drafts')) db.createObjectStore('drafts')
    }
    request.onsuccess = () => {
      const db = request.result
      // Another tab upgrading the database: let it, and reopen next time.
      db.onversionchange = () => {
        db.close()
        opening = null
      }
      resolve(db)
    }
    request.onerror = () => {
      opening = null
      reject(request.error ?? new Error("Couldn't open offline storage"))
    }
    request.onblocked = () => console.warn('Offline storage upgrade is waiting for another NoDrobe tab to close')
  })
  return opening
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function store(name: StoreName, mode: IDBTransactionMode) {
  const db = await open()
  return db.transaction(name, mode).objectStore(name)
}

export async function idbGet<T>(name: StoreName, key: IDBValidKey): Promise<T | undefined> {
  return done((await store(name, 'readonly')).get(key)) as Promise<T | undefined>
}

/** Put a value; `key` is required for stores without a key path. */
export async function idbPut(name: StoreName, value: unknown, key?: IDBValidKey): Promise<void> {
  const s = await store(name, 'readwrite')
  await done(key === undefined ? s.put(value) : s.put(value, key))
}

export async function idbDelete(name: StoreName, key: IDBValidKey | IDBKeyRange): Promise<void> {
  await done((await store(name, 'readwrite')).delete(key))
}

export async function idbGetAll<T>(name: StoreName): Promise<T[]> {
  return done((await store(name, 'readonly')).getAll()) as Promise<T[]>
}

export async function idbGetAllKeys(name: StoreName): Promise<IDBValidKey[]> {
  return done((await store(name, 'readonly')).getAllKeys())
}

export async function idbGetAllByIndex<T>(name: StoreName, index: string, value: IDBValidKey): Promise<T[]> {
  return done((await store(name, 'readonly')).index(index).getAll(value)) as Promise<T[]>
}

export async function idbClear(name: StoreName): Promise<void> {
  await done((await store(name, 'readwrite')).clear())
}

/** For tests: forget the open connection. */
export function resetDbConnection() {
  void opening?.then((db) => db.close())
  opening = null
}
