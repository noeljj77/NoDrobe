import { getSupabase, supabaseConfig } from '@/services/supabase/client'
import { PHOTO_BUCKET } from './paths'
import { reportProblem } from '@/services/problems/report'

/** A stuck upload becomes an error the owner can retry, not an endless spinner. */
const UPLOAD_TIMEOUT_MS = 90_000

export interface UploadOptions {
  onProgress?: (loaded: number, total: number) => void
  signal?: AbortSignal
}

/**
 * A downloaded photo held as bytes in memory. On iPhone, Safari can lose the data behind a
 * downloaded Blob (as with Blobs kept in IndexedDB), and anything built from it then can't be
 * read: an upload of it stalls partway. Bytes in memory are always there.
 */
export async function fetchPhotoBytes(url: string): Promise<Blob> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Download failed (${response.status})`)
  const type = response.headers.get('content-type') ?? 'image/webp'
  return new Blob([await response.arrayBuffer()], { type })
}

/**
 * Upload one file to private storage with real progress events.
 * supabase-js has no progress callback, so this talks to the Storage REST
 * endpoint directly with the user's access token (the same request supabase-js makes).
 */
export async function uploadPhoto(path: string, blob: Blob, { onProgress, signal }: UploadOptions = {}): Promise<void> {
  if (!supabaseConfig.ok) throw new Error('Supabase is not configured')
  const { data } = await getSupabase().auth.getSession()
  const token = data.session?.access_token
  if (!token) throw new Error('Your session has expired. Sign in again to upload photos.')

  const url = `${supabaseConfig.config.url}/storage/v1/object/${PHOTO_BUCKET}/${path.split('/').map(encodeURIComponent).join('/')}`
  // Read the photo before sending it: one that can't be read fails here at once, instead of
  // an upload that stalls partway on iPhone (see fetchPhotoBytes).
  let body: ArrayBuffer
  try {
    body = await blob.arrayBuffer()
  } catch (e) {
    reportProblem('upload: photo unreadable', e, { type: blob.type, bytes: blob.size })
    throw new Error("This photo couldn't be read any more. Choose it again, then save.", { cause: e })
  }

  let sentShare = 0
  const facts = () => ({ type: blob.type, bytes: blob.size, sent: Math.round(sentShare * 100) / 100, file: path.split('/').pop()?.replace(/^[0-9a-f]{8}-/, '') })
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', url)
    xhr.timeout = UPLOAD_TIMEOUT_MS
    xhr.ontimeout = () => {
      const error = new Error('The upload took too long. Check your connection and try again.')
      reportProblem('upload timed out', error, facts())
      reject(error)
    }
    xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.setRequestHeader('apikey', supabaseConfig.ok ? supabaseConfig.config.anonKey : '')
    xhr.setRequestHeader('Content-Type', blob.type || 'application/octet-stream')
    // File names are unique per upload, so the browser may cache them for a long time.
    xhr.setRequestHeader('cache-control', 'max-age=31536000')
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        sentShare = e.total ? e.loaded / e.total : 0
        onProgress?.(e.loaded, e.total)
      }
    }
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) return resolve()
      let message = `Upload failed (${xhr.status})`
      try {
        const body = JSON.parse(xhr.responseText) as { message?: string; error?: string }
        message = body.message || body.error || message
      } catch {
        /* keep default */
      }
      if (xhr.status === 413) message = 'This photo is too large. Photos can be up to 10 MB.'
      reportProblem('upload refused', new Error(message), { ...facts(), status: xhr.status })
      reject(new Error(message))
    }
    xhr.onerror = () => {
      const error = new Error("Couldn't upload the photo. Check your connection and try again.")
      reportProblem('upload failed', error, facts())
      reject(error)
    }
    xhr.onabort = () => reject(new DOMException('Upload cancelled', 'AbortError'))
    if (signal?.aborted) return reject(new DOMException('Upload cancelled', 'AbortError'))
    signal?.addEventListener('abort', () => xhr.abort(), { once: true })
    xhr.send(body)
  })
}

/** Best-effort removal; failures are logged, never thrown (the DB change already happened). */
export async function removePhotos(paths: (string | null | undefined)[]): Promise<void> {
  const list = paths.filter((p): p is string => !!p)
  if (list.length === 0) return
  const { error } = await getSupabase().storage.from(PHOTO_BUCKET).remove(list)
  if (error) console.warn('Could not remove old photos:', error.message)
}

/**
 * Upload several files at once with combined progress (0–1), e.g. a photo, its
 * thumbnail and its original. If any upload fails, all of them are removed.
 */
export async function uploadFiles(files: { path: string; blob: Blob }[], onProgress?: (fraction: number) => void): Promise<void> {
  const total = files.reduce((sum, f) => sum + f.blob.size, 0) || 1
  const loaded = files.map(() => 0)
  const report = () => onProgress?.(loaded.reduce((a, b) => a + b, 0) / total)
  const stop = new AbortController()
  const uploads = files.map((f, i) => uploadPhoto(f.path, f.blob, { signal: stop.signal, onProgress: (l) => ((loaded[i] = l), report()) }))
  try {
    await Promise.all(uploads)
  } catch (e) {
    // Stop the others and wait for them, or one could still arrive after the clean-up.
    stop.abort()
    await Promise.allSettled(uploads)
    await removePhotos(files.map((f) => f.path))
    throw e
  }
  onProgress?.(1)
}

/** Upload a photo and its thumbnail with combined progress (0–1); removes both if either fails. */
export function uploadPhotoSet(
  paths: { full: string; thumb: string },
  photo: { full: Blob; thumb: Blob },
  onProgress?: (fraction: number) => void,
): Promise<void> {
  return uploadFiles(
    [
      { path: paths.thumb, blob: photo.thumb },
      { path: paths.full, blob: photo.full },
    ],
    onProgress,
  )
}
