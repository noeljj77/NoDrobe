import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { idbClear, idbGetAll, resetDbConnection } from './db'
import { deleteDraft, draftKey, loadDraft, saveDraft, clearDrafts } from './drafts'
import {
  clearOutbox,
  discardEntry,
  enqueue,
  getOutbox,
  keepMine,
  loadOutbox,
  OfflineError,
  retryEntry,
  syncOutbox,
  unloadOutbox,
  type Applier,
  type FieldChange,
  type OutboxEntry,
} from './outbox'

const fav = (to: boolean, id = 'i1'): FieldChange => ({ kind: 'field', table: 'clothing_items', id, field: 'is_favourite', from: !to, to, label: 'Navy shirt' })
const laundry = (from: string, to: string): FieldChange => ({ kind: 'field', table: 'clothing_items', id: 'i1', field: 'laundry_status', from, to, label: 'Navy shirt' })

beforeEach(async () => {
  await loadOutbox('alice')
})

afterEach(async () => {
  unloadOutbox()
  await Promise.all([idbClear('outbox'), idbClear('drafts')])
  resetDbConnection()
})

describe('queueing changes', () => {
  it('stores changes on the device and reloads them per user', async () => {
    await enqueue(fav(true))
    await enqueue({ kind: 'wear-items', itemIds: ['i1'], wornOn: '2026-12-09', setStatus: 'worn', label: 'Navy shirt' })
    unloadOutbox()
    expect(getOutbox()).toHaveLength(0)

    await loadOutbox('alice')
    expect(getOutbox().map((e) => e.change.kind)).toEqual(['field', 'wear-items'])
    await loadOutbox('bob')
    expect(getOutbox()).toHaveLength(0)
  })

  it('merges repeat changes to a field, keeping where it started', async () => {
    await enqueue(laundry('clean', 'worn'))
    await enqueue(laundry('worn', 'washing'))
    expect(getOutbox()).toHaveLength(1)
    expect(getOutbox()[0]!.change).toMatchObject({ from: 'clean', to: 'washing' })
  })

  it('cancels a change that is undone before syncing', async () => {
    await enqueue(fav(true))
    await enqueue(fav(false))
    expect(getOutbox()).toHaveLength(0)
    expect(await idbGetAll('outbox')).toHaveLength(0)
  })

  it('keeps a laundry change made after a wear behind it, instead of merging or cancelling', async () => {
    await enqueue(laundry('clean', 'in_laundry'))
    await enqueue({ kind: 'wear-items', itemIds: ['i1'], wornOn: '2026-12-22', setStatus: 'worn', label: 'Navy shirt' })
    await enqueue(laundry('worn', 'clean'))
    await enqueue(fav(true))
    await enqueue(fav(false))
    const seen = getOutbox().map((e) => (e.change.kind === 'field' ? e.change.to : e.change.kind))
    expect(seen).toEqual(['in_laundry', 'wear-items', 'clean'])
    // Another change after that one still merges into it
    await enqueue(laundry('clean', 'in_laundry'))
    expect(getOutbox().map((e) => e.change)).toMatchObject([{ to: 'in_laundry' }, { kind: 'wear-items' }, { from: 'worn', to: 'in_laundry' }])
  })

  it('refuses changes when nobody is signed in', async () => {
    unloadOutbox()
    await expect(enqueue(fav(true))).rejects.toThrow(/sign in/i)
  })
})

describe('syncing', () => {
  it('sends changes in order and removes the ones that succeed', async () => {
    await enqueue(fav(true, 'a'))
    await enqueue(fav(true, 'b'))
    const seen: string[] = []
    const apply: Applier = async (change) => {
      if (change.kind === 'field') seen.push(change.id)
      return { status: 'done' }
    }
    expect(await syncOutbox(apply)).toEqual({ done: 2, failed: 0, conflicts: 0, interrupted: false })
    expect(seen).toEqual(['a', 'b'])
    expect(getOutbox()).toHaveLength(0)
  })

  it('stops when the connection drops, keeping the rest for later', async () => {
    await enqueue(fav(true, 'a'))
    await enqueue(fav(true, 'b'))
    const apply = vi.fn<Applier>().mockResolvedValueOnce({ status: 'done' }).mockRejectedValueOnce(new OfflineError())
    const summary = await syncOutbox(apply)
    expect(summary).toMatchObject({ done: 1, interrupted: true })
    expect(getOutbox().map((e) => [e.status, (e.change as FieldChange).id])).toEqual([['pending', 'b']])
  })

  it('runs one sync at a time', async () => {
    await enqueue(fav(true))
    const apply = vi.fn<Applier>().mockResolvedValue({ status: 'done' })
    const [a, b] = [syncOutbox(apply), syncOutbox(apply)]
    expect(a).toBe(b)
    await a
    expect(apply).toHaveBeenCalledTimes(1)
  })

  it('keeps a conflict until the user decides, never overwriting', async () => {
    await enqueue(laundry('clean', 'worn'))
    const apply = vi.fn<Applier>(async (_c, { force }) => (force ? { status: 'done' } : { status: 'conflict', serverValue: 'washing' }))
    expect(await syncOutbox(apply)).toMatchObject({ conflicts: 1 })
    const [entry] = getOutbox() as OutboxEntry[]
    expect(entry).toMatchObject({ status: 'conflict', serverValue: 'washing' })

    // A later sync leaves it alone
    await syncOutbox(apply)
    expect(apply).toHaveBeenCalledTimes(1)

    // "Keep this phone's" forces it through
    expect(await keepMine(entry!.id, apply)).toEqual({ status: 'done' })
    expect(apply).toHaveBeenLastCalledWith(entry!.change, { force: true })
    expect(getOutbox()).toHaveLength(0)
  })

  it('lets a failed change be retried or discarded', async () => {
    await enqueue(fav(true, 'a'))
    await enqueue(fav(true, 'b'))
    await syncOutbox(async () => ({ status: 'failed', error: 'Item was deleted' }))
    const [a, b] = getOutbox()
    expect(a).toMatchObject({ status: 'failed', error: 'Item was deleted', attempts: 1 })

    await retryEntry(a!.id)
    await discardEntry(b!.id)
    expect(getOutbox().map((e) => e.status)).toEqual(['pending'])
    await syncOutbox(async () => ({ status: 'done' }))
    expect(getOutbox()).toHaveLength(0)
  })

  it('clears a user’s queue on sign-out', async () => {
    await enqueue(fav(true))
    await clearOutbox('alice')
    expect(getOutbox()).toHaveLength(0)
    expect(await idbGetAll('outbox')).toHaveLength(0)
  })
})

describe('form drafts', () => {
  it('keeps unfinished forms per user until cleared', async () => {
    await saveDraft(draftKey('alice', 'item:new'), { values: { name: 'Linen shirt' } })
    await saveDraft(draftKey('bob', 'item:new'), { values: { name: 'Bob’s' } })
    expect((await loadDraft<{ name: string }>(draftKey('alice', 'item:new')))?.values).toEqual({ name: 'Linen shirt' })

    await deleteDraft(draftKey('alice', 'item:new'))
    expect(await loadDraft(draftKey('alice', 'item:new'))).toBeNull()

    await clearDrafts('bob')
    expect(await loadDraft(draftKey('bob', 'item:new'))).toBeNull()
  })
})

describe('changes made while syncing', () => {
  it('sends changes queued during a sync in the same run', async () => {
    await enqueue(fav(true, 'a'))
    const apply = vi.fn<Applier>(async (change) => {
      if (change.kind === 'field' && change.id === 'a') await enqueue(fav(true, 'b'))
      return { status: 'done' }
    })
    expect(await syncOutbox(apply)).toMatchObject({ done: 2 })
    expect(getOutbox()).toHaveLength(0)
  })

  it('never folds a newer value into the change being sent', async () => {
    await enqueue(laundry('clean', 'worn'))
    const sent: unknown[] = []
    const apply = vi.fn<Applier>(async (change) => {
      if (change.kind === 'field') sent.push(change.to)
      if (sent.length === 1) await enqueue(laundry('worn', 'in_laundry'))
      return { status: 'done' }
    })
    await syncOutbox(apply)
    expect(sent).toEqual(['worn', 'in_laundry'])
  })
})
