import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  deleteClothingItem,
  getClothingItem,
  getItemUsage,
  listCategories,
  listClothingItems,
} from './api'
import { confirmChange, findItem, patchItems, queueChange, queueFieldChange, showWear } from '@/features/sync/changes'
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

/**
 * Favourite and laundry status changes. Shown at once and queued, so they
 * work offline; the sync engine sends them (see features/sync).
 */
export function useQuickUpdate() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Pick<ClothingItemUpdate, 'is_favourite' | 'laundry_status'>; message?: string }) => {
      const item = findItem(qc, id)
      if (!item) throw new Error("This item isn't loaded yet. Try again in a moment.")
      const target = { table: 'clothing_items' as const, id, label: item.name }
      if (patch.is_favourite !== undefined) await queueFieldChange(target, 'is_favourite', item.is_favourite, patch.is_favourite)
      if (patch.laundry_status !== undefined) await queueFieldChange(target, 'laundry_status', item.laundry_status, patch.laundry_status)
      patchItems(qc, [id], () => patch as Partial<ClothingItem>)
    },
    onSuccess: (_d, { message }) => {
      if (message) confirmChange(message)
    },
    onError: (error) => toast.error(error.message),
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

/** Log a piece as worn (works offline: queued and shown at once). */
export function useLogWear() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, wornOn, setStatus }: { id: string; wornOn: string; setStatus: LaundryStatus | null }) => {
      const item = findItem(qc, id)
      if (!item) throw new Error("This item isn't loaded yet. Try again in a moment.")
      if (item.last_worn_on === wornOn) return false
      await queueChange({ kind: 'wear-items', itemIds: [id], wornOn, setStatus: setStatus === 'worn' ? 'worn' : null, label: item.name })
      showWear(qc, [id], wornOn, null, setStatus === 'worn')
      return true
    },
    onSuccess: (logged) => (logged ? confirmChange('Logged as worn today') : toast.success('Already logged for today')),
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
