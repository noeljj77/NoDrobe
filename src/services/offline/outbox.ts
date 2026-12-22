import { useSyncExternalStore } from 'react'
import { idbDelete, idbGetAllByIndex, idbPut, isOfflineStorageAvailable } from './db'
import { reportProblem } from '@/services/problems/report'

/**
 * Changes made on this device that still have to reach the server.
 *
 * Only small, well-defined changes are queued (laundry status, favourites,
 * ratings, logging what was worn). Each field change records the value it
 * started from, so syncing never overwrites something changed elsewhere in
 * the meantime: that becomes a conflict for the user to resolve.
 */
export type FieldChange = {
  kind: 'field'
  table: 'clothing_items' | 'outfits'
  id: string
  field: 'laundry_status' | 'is_favourite' | 'rating'
  from: string | number | boolean | null
  to: string | number | boolean | null
  /** What the user would call it, e.g. "Navy shirt". */
  label: string
}

export type WearChange =
  | { kind: 'wear-items'; itemIds: string[]; wornOn: string; setStatus: 'worn' | null; label: string }
  | { kind: 'wear-outfit'; outfitId: string; wornOn: string; setStatus: 'worn' | null; label: string }
  /** Take back a wear logged by mistake. */
  | { kind: 'unwear'; itemIds: string[]; wornOn: string; label: string }

export type OutboxChange = FieldChange | WearChange

export type OutboxStatus = 'pending' | 'failed' | 'conflict'

export interface OutboxEntry {
  id: string
  userId: string
  createdAt: number
  change: OutboxChange
  status: OutboxStatus
  attempts: number
  /** Why it failed (failed), or the value now on the server (conflict). */
  error?: string
  serverValue?: FieldChange['to']
}

// ---------------------------------------------------------------- state

let entries: OutboxEntry[] = []
/** The entry being sent right now: never merged into, or a newer value could be lost. */
let inFlight: string | null = null
let currentUser: string | null = null
const listeners = new Set<() => void>()
const emit = () => {
  entries = [...entries]
  for (const l of listeners) l()
}

const persist = (entry: OutboxEntry) => (isOfflineStorageAvailable() ? idbPut('outbox', entry) : Promise.resolve())
const remove = (id: string) => (isOfflineStorageAvailable() ? idbDelete('outbox', id) : Promise.resolve())

/** Load a user's queued changes from the device (on sign-in / start). */
export async function loadOutbox(userId: string): Promise<void> {
  currentUser = userId
  const stored = isOfflineStorageAvailable() ? await idbGetAllByIndex<OutboxEntry>('outbox', 'userId', userId) : []
  if (currentUser !== userId) return
  entries = stored.sort((a, b) => a.createdAt - b.createdAt)
  emit()
}

/** Forget the in-memory queue (sign-out). Stored entries are removed by clearOutbox. */
export function unloadOutbox() {
  currentUser = null
  entries = []
  emit()
}

export async function clearOutbox(userId: string): Promise<void> {
  if (!isOfflineStorageAvailable()) return
  const stored = await idbGetAllByIndex<OutboxEntry>('outbox', 'userId', userId)
  await Promise.all(stored.map((e) => idbDelete('outbox', e.id)))
  if (currentUser === userId) {
    entries = []
    emit()
  }
}

export function getOutbox(): readonly OutboxEntry[] {
  return entries
}

export function useOutbox(): readonly OutboxEntry[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => entries,
    () => entries,
  )
}

const sameTarget = (a: FieldChange, b: FieldChange) => a.table === b.table && a.id === b.id && a.field === b.field

/**
 * Queue a change. A field change to something already waiting is merged into
 * it (keeping the original starting value); changing it back cancels it. Never past a wear
 * logged in between, which sets the laundry status itself.
 */
export async function enqueue(change: OutboxChange): Promise<void> {
  if (!currentUser) throw new Error('Sign in to save changes')
  if (change.kind === 'field') {
    const at = entries.findLastIndex((e) => e.status === 'pending' && e.id !== inFlight && e.change.kind === 'field' && sameTarget(e.change, change))
    // Logging a wear changes the laundry status too: what comes after it has to be sent after it.
    const overtaken = change.field === 'laundry_status' && entries.slice(at + 1).some((e) => e.change.kind !== 'field' && e.status === 'pending')
    const waiting = overtaken ? undefined : entries[at]
    if (waiting && waiting.change.kind === 'field') {
      if (waiting.change.from === change.to) {
        entries = entries.filter((e) => e !== waiting)
        emit()
        await remove(waiting.id)
        return
      }
      const merged: OutboxEntry = { ...waiting, change: { ...waiting.change, to: change.to } }
      entries = entries.map((e) => (e === waiting ? merged : e))
      emit()
      await persist(merged)
      return
    }
  }
  // Strictly increasing, so changes made in the same millisecond (a wear and its undo) keep their order after a restart.
  const createdAt = Math.max(Date.now(), (entries.at(-1)?.createdAt ?? 0) + 1)
  const entry: OutboxEntry = { id: crypto.randomUUID(), userId: currentUser, createdAt, change, status: 'pending', attempts: 0 }
  entries = [...entries, entry]
  emit()
  await persist(entry)
}

// ---------------------------------------------------------------- syncing

/** Thrown by an applier when the network is unreachable: stop and try later. */
export class OfflineError extends Error {
  constructor(message = 'No connection') {
    super(message)
    this.name = 'OfflineError'
  }
}

export type ApplyResult =
  | { status: 'done' }
  | { status: 'conflict'; serverValue: FieldChange['to'] }
  | { status: 'failed'; error: string }

export type Applier = (change: OutboxChange, options: { force: boolean }) => Promise<ApplyResult>

export interface SyncSummary {
  done: number
  failed: number
  conflicts: number
  /** True if the connection dropped part-way. */
  interrupted: boolean
}

let running: Promise<SyncSummary> | null = null

/**
 * Send waiting changes in order, including any queued while this runs.
 * Only one sync runs at a time.
 */
export function syncOutbox(apply: Applier): Promise<SyncSummary> {
  if (running) return running
  running = (async () => {
    const summary: SyncSummary = { done: 0, failed: 0, conflicts: 0, interrupted: false }
    const tried = new Set<string>()
    for (;;) {
      const entry = entries.find((e) => e.status === 'pending' && !tried.has(e.id))
      if (!entry) break
      tried.add(entry.id)
      inFlight = entry.id
      let result: ApplyResult
      try {
        result = await apply(entry.change, { force: false })
      } catch (e) {
        if (e instanceof OfflineError) {
          summary.interrupted = true
          break
        }
        result = { status: 'failed', error: e instanceof Error ? e.message : String(e) }
      } finally {
        inFlight = null
      }
      await settle(entry, result, summary)
    }
    return summary
  })().finally(() => {
    running = null
  })
  return running
}

async function settle(entry: OutboxEntry, result: ApplyResult, summary: SyncSummary) {
  if (result.status === 'done') {
    entries = entries.filter((e) => e.id !== entry.id)
    emit()
    await remove(entry.id)
    summary.done++
    return
  }
  // Dropped or signed out while it was being sent: don't put it back on the device.
  if (!entries.some((e) => e.id === entry.id)) return
  const next: OutboxEntry =
    result.status === 'conflict'
      ? { ...entry, status: 'conflict', serverValue: result.serverValue, attempts: entry.attempts + 1 }
      : { ...entry, status: 'failed', error: result.error, attempts: entry.attempts + 1 }
  entries = entries.map((e) => (e.id === entry.id ? next : e))
  emit()
  await persist(next)
  if (result.status === 'conflict') summary.conflicts++
  else {
    summary.failed++
    // The kind of change and why, not what it was about (a label is a piece's name).
    const label = 'label' in entry.change && typeof entry.change.label === 'string' ? entry.change.label : ''
    reportProblem('sync failed', label ? result.error.split(label).join('…') : result.error, { kind: entry.change.kind, attempts: next.attempts })
  }
}

/** Conflict: apply this device's value anyway ("keep mine"). */
export async function keepMine(id: string, apply: Applier): Promise<ApplyResult> {
  const entry = entries.find((e) => e.id === id)
  if (!entry) return { status: 'done' }
  let result: ApplyResult
  try {
    result = await apply(entry.change, { force: true })
  } catch (e) {
    result = { status: 'failed', error: e instanceof OfflineError ? 'No connection. Try again when online.' : e instanceof Error ? e.message : String(e) }
  }
  await settle(entry, result, { done: 0, failed: 0, conflicts: 0, interrupted: false })
  return result
}

/** Put a failed change back in the queue. */
export async function retryEntry(id: string): Promise<void> {
  const entry = entries.find((e) => e.id === id)
  if (!entry) return
  const next: OutboxEntry = { ...entry, status: 'pending', error: undefined, serverValue: undefined }
  entries = entries.map((e) => (e.id === id ? next : e))
  emit()
  await persist(next)
}

/** Drop a change ("keep theirs" for a conflict, or give up on a failed one). */
export async function discardEntry(id: string): Promise<void> {
  entries = entries.filter((e) => e.id !== id)
  emit()
  await remove(id)
}
