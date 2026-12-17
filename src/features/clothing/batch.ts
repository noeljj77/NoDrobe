import { useSyncExternalStore } from 'react'
import { deleteDraft, draftKey, draftKeys, loadDraft, saveDraft } from '@/services/offline/drafts'
import { processPhoto, type ProcessedPhoto } from '@/services/image/processPhoto'
import { reportProblem } from '@/services/problems/report'
import { EMPTY_ITEM_FORM, type ItemFormValues } from './schema'
import type { PhotoChoice } from './usePhotoStep'

/**
 * Adding several pieces at once: the photos are prepared and their backgrounds removed here, one
 * at a time, while the owner goes through them. Each waits as an Add-clothing draft
 * ("item:batch:{id}"), so it survives closing the app and opens exactly like a half-added piece.
 */

export const BATCH_LIMIT = 10
export const batchForm = (id: string) => `item:batch:${id}`

export interface BatchEntry {
  id: string
  /** Preparing the photo, removing its background, or ready to add. */
  state: 'preparing' | 'cutting' | 'ready'
  thumb: Blob | null
}

let owner: string | null = null
let entries: BatchEntry[] = []
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()
/** Pieces open in the Add screen: the screen looks after their cut-out from then on. */
const claimed = new Set<string>()
const cutting = new Map<string, AbortController>()
let cutQueue: Promise<void> = Promise.resolve()

const emit = () => listeners.forEach((l) => l())
const update = (id: string, patch: Partial<BatchEntry>) => {
  entries = entries.map((e) => (e.id === id ? { ...e, ...patch } : e))
  emit()
}
const keyOf = (id: string) => (owner ? draftKey(owner, batchForm(id)) : '')
/** Sortable, so pieces keep the order they were picked in. */
let lastTime = 0
const newId = () => {
  lastTime = Math.max(Date.now(), lastTime + 1)
  return `${lastTime.toString(36).padStart(9, '0')}-${Math.random().toString(36).slice(2, 7)}`
}

/** Load what's waiting for this person (once), and finish any cut-outs the app was closed during. */
export function loadBatch(userId: string): Promise<void> {
  if (owner === userId && loading) return loading
  owner = userId
  entries = []
  claimed.clear()
  cutting.forEach((c) => c.abort())
  cutting.clear()
  emit()
  const prefix = draftKey(userId, batchForm(''))
  loading = (async () => {
    for (const key of await draftKeys(prefix)) {
      const draft = await loadDraft<ItemFormValues>(key)
      const photo = draft?.photo
      if (!photo || !('plain' in photo) || owner !== userId) continue
      const id = key.slice(prefix.length)
      const waiting = photo.useCutout && !photo.cutout
      entries = [...entries, { id, state: waiting ? 'cutting' : 'ready', thumb: (photo.cutout ?? photo.plain).thumb }]
      emit()
      if (waiting) queueCutout(id, photo as PhotoChoice, draft.values)
    }
  })()
  return loading
}

function queueCutout(id: string, choice: PhotoChoice, values: ItemFormValues) {
  const userAtStart = owner
  cutQueue = cutQueue.then(async () => {
    if (claimed.has(id) || owner !== userAtStart || !entries.some((e) => e.id === id)) return
    const controller = new AbortController()
    cutting.set(id, controller)
    let next: PhotoChoice
    try {
      const { cutOutPhoto } = await import('@/services/image/removeBackground')
      const { cutout, outline } = await cutOutPhoto(choice.plain, { signal: controller.signal })
      next = { ...choice, cutout, outline, useCutout: true }
    } catch (e) {
      if (controller.signal.aborted) return
      const reason = e && typeof e === 'object' && 'reason' in e ? String(e.reason) : 'unavailable'
      if (reason !== 'offline' && reason !== 'no-garment' && reason !== 'cancelled') reportProblem('add several: cut-out failed', e, { reason })
      next = { ...choice, useCutout: false } // keep the original photo
    } finally {
      cutting.delete(id)
    }
    if (claimed.has(id) || owner !== userAtStart || !entries.some((e) => e.id === id)) return
    await saveDraft(keyOf(id), { values, photo: next })
    update(id, { state: 'ready', thumb: (next.useCutout && next.cutout ? next.cutout : next.plain).thumb })
  })
}

/** Prepare the chosen photos (all first, so each shows quickly), then remove their backgrounds one by one. */
export async function addBatchPhotos(userId: string, files: File[]): Promise<number> {
  await loadBatch(userId)
  const room = Math.max(0, BATCH_LIMIT - entries.length)
  const picked = files.slice(0, room).map((file) => ({ id: newId(), file }))
  entries = [...entries, ...picked.map(({ id }) => ({ id, state: 'preparing' as const, thumb: null }))]
  emit()
  const prepared: { id: string; plain: ProcessedPhoto }[] = []
  for (const { id, file } of picked) {
    try {
      const plain = await processPhoto(file, 'portrait')
      const values: ItemFormValues = { ...EMPTY_ITEM_FORM, primary_colour: plain.colours[0] ?? '' }
      const choice: PhotoChoice = { plain, cutout: null, useCutout: true }
      await saveDraft(draftKey(userId, batchForm(id)), { values, photo: choice })
      update(id, { state: 'cutting', thumb: plain.thumb })
      prepared.push({ id, plain })
    } catch (e) {
      reportProblem('add several: photo not prepared', e, { type: file.type, bytes: file.size })
      entries = entries.filter((x) => x.id !== id)
      emit()
    }
  }
  for (const { id, plain } of prepared) queueCutout(id, { plain, cutout: null, useCutout: true }, { ...EMPTY_ITEM_FORM, primary_colour: plain.colours[0] ?? '' })
  return prepared.length
}

/** The piece is open in the Add screen: stop working on it here. */
export function claimBatchEntry(id: string) {
  claimed.add(id)
  cutting.get(id)?.abort()
}

/** Back from the Add screen without saving: it waits in the list again as it was left. */
export function releaseBatchEntry(id: string) {
  claimed.delete(id)
  void loadDraft<ItemFormValues>(keyOf(id)).then((draft) => {
    const photo = draft?.photo
    if (photo && 'plain' in photo) update(id, { state: 'ready', thumb: (photo.useCutout && photo.cutout ? photo.cutout : photo.plain).thumb })
  })
}

/** Saved to the wardrobe, or taken out of the list. */
export async function removeBatchEntry(id: string) {
  cutting.get(id)?.abort()
  claimed.delete(id)
  entries = entries.filter((e) => e.id !== id)
  emit()
  if (owner) await deleteDraft(keyOf(id))
}

/** The next piece waiting after `id` (or the first), for going straight on after saving. */
export function nextBatchEntry(after?: string): BatchEntry | undefined {
  const rest = entries.filter((e) => e.id !== after)
  return rest.find((e) => after === undefined || e.id > after) ?? rest[0]
}

export const batchCount = () => entries.length

export function useBatch(): BatchEntry[] {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => entries,
  )
}

/** For tests. */
export function resetBatch() {
  owner = null
  entries = []
  loading = null
  claimed.clear()
  cutting.clear()
  cutQueue = Promise.resolve()
}
