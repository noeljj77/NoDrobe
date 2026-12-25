import type { QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { WearRow } from '@/features/calendar/types'
import type { ClothingItem } from '@/features/clothing/types'
import type { OutfitWithItems } from '@/features/outfits/types'
import { enqueue, type FieldChange, type OutboxChange } from '@/services/offline/outbox'
import { requestSync } from './engine'

/**
 * Supported offline changes: queue them, show them straight away in the
 * cached data, and let the sync engine send them.
 */
export async function queueChange(change: OutboxChange): Promise<void> {
  await enqueue(change)
  requestSync()
}

/** Toast that says whether the change is already on its way or waiting for a connection. */
export function confirmChange(message: string, undo?: () => void | Promise<void>) {
  const id = toast.success(message, {
    description: navigator.onLine ? undefined : "Saved on this phone. It syncs when you're back online.",
    // With an Undo it's closed below, so it never goes while someone is on it.
    duration: undo ? Infinity : undefined,
    action: undo && { label: 'Undo', onClick: () => void Promise.resolve(undo()).catch((e: Error) => toast.error(e.message)) },
  })
  if (undo) closeWhenLeft(id)
}

/** Time to reach Undo by touch, and by keyboard (it's many Tabs away). */
const UNDO_MS = 6000
const UNDO_KEYBOARD_MS = 20_000

/** Close a message after a while, but not while it has the focus or the pointer, or the app is in the background. */
function closeWhenLeft(id: string | number) {
  const byKeyboard = !!document.activeElement?.matches(':focus-visible')
  const check = () => {
    const inUse = document.hidden || !!document.querySelector('[data-sonner-toaster]')?.matches(':hover, :focus-within')
    if (inUse) setTimeout(check, 1500)
    else toast.dismiss(id)
  }
  setTimeout(check, byKeyboard ? UNDO_KEYBOARD_MS : UNDO_MS)
}

/** Every piece already counts as worn that day: say so rather than claim something was logged. */
export function sayAlreadyWorn(isToday: boolean) {
  const day = isToday ? 'today' : 'that day'
  toast(`Already worn ${day}`, { description: `Every piece here is already logged for ${day}. Each counts once a day, so nothing was added.`, duration: 6000 })
}

// ------------------------------------------------------------ cache helpers

export function findItem(qc: QueryClient, id: string): ClothingItem | undefined {
  const detail = qc.getQueryData<ClothingItem>(['clothing', 'detail', id])
  const listed = qc.getQueryData<ClothingItem[]>(['clothing', 'list'])?.find((i) => i.id === id)
  if (!detail || !listed) return detail ?? listed
  // A piece's own screen, opened a while ago, may hold an older copy than the list (or the other way round).
  const at = (key: readonly string[]) => qc.getQueryState(key)?.dataUpdatedAt ?? 0
  return at(['clothing', 'list']) > at(['clothing', 'detail', id]) ? listed : detail
}

export function findOutfit(qc: QueryClient, id: string): OutfitWithItems | undefined {
  return qc.getQueryData<OutfitWithItems>(['outfits', 'detail', id]) ?? qc.getQueryData<OutfitWithItems[]>(['outfits', 'list'])?.find((o) => o.id === id)
}

export function patchItems(qc: QueryClient, ids: readonly string[], patch: (item: ClothingItem) => Partial<ClothingItem>) {
  const apply = (i: ClothingItem) => (ids.includes(i.id) ? { ...i, ...patch(i) } : i)
  qc.setQueryData<ClothingItem[]>(['clothing', 'list'], (list) => list?.map(apply))
  for (const id of ids) qc.setQueryData<ClothingItem>(['clothing', 'detail', id], (item) => (item ? apply(item) : item))
}

export function patchOutfit(qc: QueryClient, id: string, patch: Partial<OutfitWithItems>) {
  const apply = (o: OutfitWithItems) => (o.id === id ? { ...o, ...patch } : o)
  qc.setQueryData<OutfitWithItems[]>(['outfits', 'list'], (list) => list?.map(apply))
  qc.setQueryData<OutfitWithItems>(['outfits', 'detail', id], (o) => (o ? apply(o) : o))
}

/** Queue a single-field change, starting from the value currently shown. */
export async function queueFieldChange(
  target: { table: FieldChange['table']; id: string; label: string },
  field: FieldChange['field'],
  from: FieldChange['from'],
  to: FieldChange['to'],
) {
  if (from === to) return
  await queueChange({ kind: 'field', ...target, field, from, to })
}

/**
 * Show a wear straight away: counts, last-worn date and laundry status on the
 * pieces, and the day in any loaded calendar range. The server recomputes all
 * of it when the change syncs.
 */
export function showWear(qc: QueryClient, itemIds: readonly string[], wornOn: string, outfitId: string | null, setWorn: boolean) {
  patchItems(qc, itemIds, (i) => ({
    wear_count: i.last_worn_on === wornOn ? i.wear_count : i.wear_count + 1,
    last_worn_on: !i.last_worn_on || wornOn > i.last_worn_on ? wornOn : i.last_worn_on,
    ...(setWorn ? { laundry_status: 'worn' as const } : {}),
  }))
  if (outfitId) qc.setQueryData<string[]>(['outfits', 'wear', outfitId], (days) => (days && !days.includes(wornOn) ? [...days, wornOn].sort().reverse() : days))
  for (const [key, rows] of qc.getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] })) {
    const [, , from, to] = key as [string, string, string, string]
    if (!rows || wornOn < from || wornOn > to) continue
    const missing = itemIds.filter((id) => !rows.some((r) => r.clothing_item_id === id && r.worn_on === wornOn))
    qc.setQueryData<WearRow[]>(key, [...rows, ...missing.map((id) => ({ clothing_item_id: id, outfit_id: outfitId, worn_on: wornOn }))])
  }
}

/** Is every one of these pieces already logged as worn that day? Then logging them again adds nothing. */
export function allWorn(qc: QueryClient, itemIds: readonly string[], wornOn: string): boolean {
  const logged = new Set(
    qc.getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] }).flatMap(([, rows]) => (rows ?? []).filter((r) => r.worn_on === wornOn).map((r) => r.clothing_item_id)),
  )
  return itemIds.length > 0 && itemIds.every((id) => logged.has(id) || findItem(qc, id)?.last_worn_on === wornOn)
}

/** Take a removed wear out of everything loaded, so nothing goes on believing the pieces were worn that day. */
export function showWearRemoved(qc: QueryClient, itemIds: readonly string[], wornOn: string) {
  for (const [key, rows] of qc.getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] }))
    if (rows) qc.setQueryData<WearRow[]>(key, rows.filter((r) => r.worn_on !== wornOn || !itemIds.includes(r.clothing_item_id)))
  const before = (id: string) =>
    qc
      .getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] })
      .flatMap(([, rows]) => (rows ?? []).filter((r) => r.clothing_item_id === id && r.worn_on < wornOn).map((r) => r.worn_on))
      .sort()
      .at(-1) ?? null
  patchItems(qc, itemIds, (i) => ({
    wear_count: Math.max(0, i.wear_count - 1),
    last_worn_on: i.last_worn_on === wornOn ? before(i.id) : i.last_worn_on,
  }))
}

/** Set laundry status on several pieces: shown at once and queued. Returns how to put them back. */
export async function setLaundry(qc: QueryClient, ids: readonly string[], status: ClothingItem['laundry_status']): Promise<() => Promise<void>> {
  const before = ids.map((id) => findItem(qc, id)).filter((i): i is ClothingItem => !!i && i.laundry_status !== status)
  for (const i of before) await queueFieldChange({ table: 'clothing_items', id: i.id, label: i.name }, 'laundry_status', i.laundry_status, status)
  patchItems(qc, ids, () => ({ laundry_status: status }))
  return async () => {
    for (const i of before) {
      const now = findItem(qc, i.id)
      if (now) await queueFieldChange({ table: 'clothing_items', id: i.id, label: i.name }, 'laundry_status', now.laundry_status, i.laundry_status)
      patchItems(qc, [i.id], () => ({ laundry_status: i.laundry_status }))
    }
  }
}

/**
 * Log pieces as worn today, shown at once and queued. Returns how to take it back:
 * only pieces this logged, so anything already worn today stays logged.
 */
export async function logWornToday(
  qc: QueryClient,
  change: Extract<OutboxChange, { kind: 'wear-items' | 'wear-outfit' }>,
  itemIds: readonly string[],
): Promise<() => Promise<void>> {
  const { wornOn, label } = change
  const before = itemIds.map((id) => findItem(qc, id)).filter((i): i is ClothingItem => !!i && i.last_worn_on !== wornOn)
  await queueChange(change)
  showWear(qc, itemIds, wornOn, change.kind === 'wear-outfit' ? change.outfitId : null, change.setStatus === 'worn')
  return async () => {
    const ids = before.map((i) => i.id)
    if (ids.length === 0) return
    await queueChange({ kind: 'unwear', itemIds: ids, wornOn, label })
    for (const i of before) {
      const now = findItem(qc, i.id)
      if (now) await queueFieldChange({ table: 'clothing_items', id: i.id, label: i.name }, 'laundry_status', now.laundry_status, i.laundry_status)
      patchItems(qc, [i.id], () => ({ wear_count: i.wear_count, last_worn_on: i.last_worn_on, laundry_status: i.laundry_status }))
    }
    if (change.kind === 'wear-outfit') qc.setQueryData<string[]>(['outfits', 'wear', change.outfitId], (days) => days?.filter((d) => d !== wornOn))
    for (const [key, rows] of qc.getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] }))
      if (rows) qc.setQueryData<WearRow[]>(key, rows.filter((r) => r.worn_on !== wornOn || !ids.includes(r.clothing_item_id)))
  }
}
