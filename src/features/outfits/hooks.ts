import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { clothingKeys, useClothingItems } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { countUpcomingPlans, deleteOutfit, getOutfit, getOutfitWearDates, listOutfits, listRecentlyWornOutfitIds, markOutfitWorn, saveOutfit, updateOutfit } from './api'
import type { OutfitWithItems } from './types'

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

export function useSaveOutfit() {
  const qc = useQueryClient()
  const invalidate = useInvalidateOutfitDependents()
  return useMutation({
    mutationFn: saveOutfit,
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

/** Optimistic favourite / rating changes with rollback. */
export function useOutfitQuickUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: { is_favourite?: boolean; rating?: number | null } }) => updateOutfit(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: outfitKeys.all })
      const prevList = qc.getQueryData<OutfitWithItems[]>(outfitKeys.list())
      const prevItem = qc.getQueryData<OutfitWithItems>(outfitKeys.detail(id))
      const apply = (o: OutfitWithItems) => (o.id === id ? { ...o, ...patch } : o)
      if (prevList) qc.setQueryData(outfitKeys.list(), prevList.map(apply))
      if (prevItem) qc.setQueryData(outfitKeys.detail(id), apply(prevItem))
      return { prevList, prevItem }
    },
    onError: (error, { id }, ctx) => {
      if (ctx?.prevList) qc.setQueryData(outfitKeys.list(), ctx.prevList)
      if (ctx?.prevItem) qc.setQueryData(outfitKeys.detail(id), ctx.prevItem)
      toast.error(error.message)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: outfitKeys.list() }),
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

export function useMarkOutfitWorn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, wornOn }: { id: string; wornOn: string }) => markOutfitWorn(id, wornOn),
    onSuccess: (created, { id }) => {
      toast.success(created > 0 ? 'Logged as worn' : 'Already logged for that day')
      // Wear counts, last-worn dates and laundry status changed on the pieces.
      void qc.invalidateQueries({ queryKey: clothingKeys.all })
      void qc.invalidateQueries({ queryKey: outfitKeys.wear(id) })
      void qc.invalidateQueries({ queryKey: outfitKeys.recentlyWorn() })
      void qc.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error) => toast.error(error.message),
  })
}
