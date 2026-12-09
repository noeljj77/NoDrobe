import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  deleteClothingItem,
  getClothingItem,
  getItemUsage,
  listCategories,
  listClothingItems,
  logItemWorn,
  updateClothingItem,
} from './api'
import { createCategory, deleteCategory, renameCategory } from './categories'
import type { LaundryStatus } from './options'
import { indexCategories, type ClothingItem, type ClothingItemUpdate } from './types'

export const clothingKeys = {
  all: ['clothing'] as const,
  list: () => ['clothing', 'list'] as const,
  detail: (id: string) => ['clothing', 'detail', id] as const,
  usage: (id: string) => ['clothing', 'usage', id] as const,
  categories: () => ['categories'] as const,
}

export function useClothingItems() {
  return useQuery({ queryKey: clothingKeys.list(), queryFn: listClothingItems, staleTime: 5 * 60_000 })
}

export function useClothingItem(id: string) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: clothingKeys.detail(id),
    queryFn: () => getClothingItem(id),
    initialData: () => qc.getQueryData<ClothingItem[]>(clothingKeys.list())?.find((i) => i.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(clothingKeys.list())?.dataUpdatedAt,
  })
}

export function useItemUsage(id: string) {
  return useQuery({ queryKey: clothingKeys.usage(id), queryFn: () => getItemUsage(id) })
}

export function useCategories() {
  const query = useQuery({ queryKey: clothingKeys.categories(), queryFn: listCategories, staleTime: 60 * 60_000 })
  const index = useMemo(() => indexCategories(query.data ?? []), [query.data])
  return { ...query, index }
}

/** Put a fresh item into the list and detail caches. */
export function useCacheItem() {
  const qc = useQueryClient()
  return (item: ClothingItem) => {
    qc.setQueryData<ClothingItem[]>(clothingKeys.list(), (list) => {
      if (!list) return list
      const exists = list.some((i) => i.id === item.id)
      return exists ? list.map((i) => (i.id === item.id ? item : i)) : [item, ...list]
    })
    qc.setQueryData(clothingKeys.detail(item.id), item)
  }
}

/** Optimistic single-field updates (favourite, laundry status) with rollback on failure. */
export function useQuickUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: ClothingItemUpdate; message?: string }) => updateClothingItem(id, patch),
    onMutate: async ({ id, patch }) => {
      await qc.cancelQueries({ queryKey: clothingKeys.all })
      const prevList = qc.getQueryData<ClothingItem[]>(clothingKeys.list())
      const prevItem = qc.getQueryData<ClothingItem>(clothingKeys.detail(id))
      const apply = (i: ClothingItem) => (i.id === id ? ({ ...i, ...patch } as ClothingItem) : i)
      if (prevList) qc.setQueryData(clothingKeys.list(), prevList.map(apply))
      if (prevItem) qc.setQueryData(clothingKeys.detail(id), apply(prevItem))
      return { prevList, prevItem }
    },
    onError: (error, { id }, ctx) => {
      if (ctx?.prevList) qc.setQueryData(clothingKeys.list(), ctx.prevList)
      if (ctx?.prevItem) qc.setQueryData(clothingKeys.detail(id), ctx.prevItem)
      toast.error(error.message)
    },
    onSuccess: (item, { message }) => {
      qc.setQueryData(clothingKeys.detail(item.id), item)
      if (message) toast.success(message)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: clothingKeys.list() }),
  })
}

export function useDeleteItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteClothingItem,
    onSuccess: (_, item) => {
      qc.setQueryData<ClothingItem[]>(clothingKeys.list(), (list) => list?.filter((i) => i.id !== item.id))
      qc.removeQueries({ queryKey: clothingKeys.detail(item.id) })
      qc.invalidateQueries({ queryKey: ['outfits'] })
    },
  })
}

export function useLogWear() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ id, wornOn, setStatus }: { id: string; wornOn: string; setStatus: LaundryStatus | null }) =>
      logItemWorn(id, wornOn, setStatus),
    onSuccess: async (created, { id }) => {
      toast.success(created ? 'Logged as worn today' : 'Already logged for today')
      const fresh = await getClothingItem(id)
      if (fresh) {
        qc.setQueryData(clothingKeys.detail(id), fresh)
        qc.setQueryData<ClothingItem[]>(clothingKeys.list(), (list) => list?.map((i) => (i.id === id ? fresh : i)))
      }
      // The calendar and statistics read wear history.
      void qc.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (error) => toast.error(error.message),
  })
}

// ------------------------------------------------------------------ Categories

export function useCategoryMutations() {
  const qc = useQueryClient()
  const onSettled = () => qc.invalidateQueries({ queryKey: clothingKeys.categories() })
  return {
    create: useMutation({ mutationFn: createCategory, onSettled }),
    rename: useMutation({ mutationFn: ({ id, name }: { id: string; name: string }) => renameCategory(id, name), onSettled }),
    remove: useMutation({ mutationFn: deleteCategory, onSettled }),
  }
}
