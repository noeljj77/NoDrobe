import { useMemo, useRef } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useClothingItems } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { countUpcomingPlans, deleteOutfit, getOutfit, getOutfitWearDates, listOutfits, listRecentlyWornOutfitIds, saveOutfit, findAttempt, samePieces, type OutfitAttempt } from './api'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { allWorn, confirmChange, findOutfit, logWornToday, patchOutfit, queueFieldChange, sayAlreadyWorn } from '@/features/sync/changes'
import type { OutfitFormValues } from './schema'
import type { OutfitWithItems, Selection } from './types'

export const outfitKeys = {
  all: ['outfits'] as const,
  list: () => ['outfits', 'list'] as const,
  detail: (id: string) => ['outfits', 'detail', id] as const,
  plans: (id: string) => ['outfits', 'plans', id] as const,
  wear: (id: string) => ['outfits', 'wear', id] as const,
  recentlyWorn: () => ['outfits', 'recently-worn'] as const,
}

export function useRecentlyWornOutfits() {
  const outfits = useOutfits()
  const ids = useQuery({ queryKey: outfitKeys.recentlyWorn(), queryFn: () => listRecentlyWornOutfitIds() })
  const list = useMemo(() => {
    const byId = new Map((outfits.data ?? []).map((o) => [o.id, o]))
    return (ids.data ?? []).map((id) => byId.get(id)).filter((o): o is OutfitWithItems => !!o)
  }, [outfits.data, ids.data])
  return { data: list, isPending: outfits.isPending || ids.isPending }
}

export function useOutfitWear(id: string) {
  return useQuery({ queryKey: outfitKeys.wear(id), queryFn: () => getOutfitWearDates(id) })
}

export function useOutfits() {
  return useQuery({ queryKey: outfitKeys.list(), queryFn: listOutfits, staleTime: 5 * 60_000 })
}

export function useOutfit(id: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: outfitKeys.detail(id),
    queryFn: () => getOutfit(id),
    enabled: !!id,
    initialData: () => qc.getQueryData<OutfitWithItems[]>(outfitKeys.list())?.find((o) => o.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(outfitKeys.list())?.dataUpdatedAt,
  })
}

export function useUpcomingPlans(id: string, enabled = true) {
  return useQuery({ queryKey: outfitKeys.plans(id), queryFn: () => countUpcomingPlans(id), enabled })
}

/** Clothing items by id, for rendering outfit pieces from the cached wardrobe list. */
export function useItemMap() {
  const query = useClothingItems()
  const map = useMemo(() => new Map<string, ClothingItem>((query.data ?? []).map((i) => [i.id, i])), [query.data])
  return { ...query, map }
}

function useInvalidateOutfitDependents() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: outfitKeys.all })
    // Item detail screens list the outfits each item is in.
    void qc.invalidateQueries({ queryKey: ['clothing', 'usage'] })
  }
}

/**
 * Save an outfit. When a new one fails, trying again first looks whether it was saved after all and
 * then updates it, so a lost reply never makes two. `form`: this screen makes a single outfit, so a
 * second try is the same one even with other pieces; `earlier` is a try from before a reload.
 */
export function useSaveOutfit({ form = false, earlier = null }: { form?: boolean; earlier?: OutfitAttempt | null } = {}) {
  const qc = useQueryClient()
  const unsure = useRef<OutfitAttempt | null>(earlier)
  const invalidate = useInvalidateOutfitDependents()
  return useMutation({
    mutationFn: async (input: { id: string | null; values: OutfitFormValues; selection: Selection[]; onSend?: (attempt: OutfitAttempt) => Promise<void> }) => {
      if (input.id) return saveOutfit(input)
      const attempt: OutfitAttempt = {
        name: input.values.name.trim(),
        itemIds: input.selection.map((s) => s.itemId),
        known: (qc.getQueryData<OutfitWithItems[]>(outfitKeys.list()) ?? []).map((o) => o.id),
      }
      const last = unsure.current && (form || samePieces(unsure.current, attempt)) ? unsure.current : null
      if (last) {
        attempt.known = last.known
        attempt.id = (await findAttempt(last))?.id
      }
      unsure.current = attempt
      await input.onSend?.(attempt)
      const saved = await saveOutfit({ ...input, id: attempt.id ?? null, attempt })
      unsure.current = null
      return saved
    },
    onSuccess: (outfit) => {
      qc.setQueryData(outfitKeys.detail(outfit.id), outfit)
      qc.setQueryData<OutfitWithItems[]>(outfitKeys.list(), (list) => {
        if (!list) return list
        return list.some((o) => o.id === outfit.id) ? list.map((o) => (o.id === outfit.id ? outfit : o)) : [outfit, ...list]
      })
      invalidate()
    },
  })
}

/** Favourite and rating changes: shown at once and queued, so they work offline. */
export function useOutfitQuickUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: { is_favourite?: boolean; rating?: number | null } }) => {
      const outfit = findOutfit(qc, id)
      if (!outfit) throw new Error("This outfit isn't loaded yet. Try again in a moment.")
      const target = { table: 'outfits' as const, id, label: outfit.name }
      if (patch.is_favourite !== undefined) await queueFieldChange(target, 'is_favourite', outfit.is_favourite, patch.is_favourite)
      if (patch.rating !== undefined) await queueFieldChange(target, 'rating', outfit.rating, patch.rating)
      patchOutfit(qc, id, patch)
    },
    onError: (error) => toast.error(error.message),
  })
}

export function useDeleteOutfit() {
  const qc = useQueryClient()
  const invalidate = useInvalidateOutfitDependents()
  return useMutation({
    mutationFn: deleteOutfit,
    onSuccess: (_, id) => {
      qc.setQueryData<OutfitWithItems[]>(outfitKeys.list(), (list) => list?.filter((o) => o.id !== id))
      qc.removeQueries({ queryKey: outfitKeys.detail(id) })
      invalidate()
    },
  })
}

/** Log an outfit as worn on a day (works offline: queued and shown at once). */
export function useMarkOutfitWorn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, wornOn }: { id: string; wornOn: string }) => {
      const outfit = findOutfit(qc, id)
      if (!outfit) throw new Error("This outfit isn't loaded yet. Try again in a moment.")
      // Pieces only become "worn" for today's outfit (logging an earlier day keeps a wash since).
      const isToday = wornOn === toDateKey(new Date())
      const itemIds = outfit.outfit_items.map((i) => i.clothing_item_id)
      if (allWorn(qc, itemIds, wornOn)) return sayAlreadyWorn(isToday)
      const undo = await logWornToday(
        qc,
        { kind: 'wear-outfit', outfitId: id, wornOn, setStatus: isToday ? 'worn' : null, label: outfit.name },
        itemIds,
      )
      // An earlier day is logged from the calendar, which has its own remove button.
      confirmChange(isToday ? 'Logged as worn today' : 'Logged as worn', isToday ? undo : undefined)
    },
    onError: (error) => toast.error(error.message),
  })
}
