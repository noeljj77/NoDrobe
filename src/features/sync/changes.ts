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
export function confirmChange(message: string) {
  if (navigator.onLine) toast.success(message)
  else toast.success(message, { description: "Saved on this phone. It syncs when you're back online." })
}

// ------------------------------------------------------------ cache helpers

export function findItem(qc: QueryClient, id: string): ClothingItem | undefined {
  return qc.getQueryData<ClothingItem>(['clothing', 'detail', id]) ?? qc.getQueryData<ClothingItem[]>(['clothing', 'list'])?.find((i) => i.id === id)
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
  for (const [key, rows] of qc.getQueriesData<WearRow[]>({ queryKey: ['calendar', 'wear'] })) {
    const [, , from, to] = key as [string, string, string, string]
    if (!rows || wornOn < from || wornOn > to) continue
    const missing = itemIds.filter((id) => !rows.some((r) => r.clothing_item_id === id && r.worn_on === wornOn))
    qc.setQueryData<WearRow[]>(key, [...rows, ...missing.map((id) => ({ clothing_item_id: id, outfit_id: outfitId, worn_on: wornOn }))])
  }
}
