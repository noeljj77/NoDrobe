import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { deleteWishlistItem, getWishlistItem, listWishlist, setPurchased } from './api'
import type { WishlistItem } from './types'

export const wishlistKeys = {
  all: ['wishlist'] as const,
  list: () => ['wishlist', 'list'] as const,
  detail: (id: string) => ['wishlist', 'detail', id] as const,
}

export function useWishlist() {
  return useQuery({ queryKey: wishlistKeys.list(), queryFn: listWishlist, staleTime: 5 * 60_000 })
}

export function useWishlistItem(id: string | undefined) {
  const qc = useQueryClient()
  return useQuery({
    queryKey: wishlistKeys.detail(id ?? ''),
    queryFn: () => getWishlistItem(id!),
    enabled: !!id,
    initialData: () => qc.getQueryData<WishlistItem[]>(wishlistKeys.list())?.find((e) => e.id === id),
    initialDataUpdatedAt: () => qc.getQueryState(wishlistKeys.list())?.dataUpdatedAt,
  })
}

/** Put a saved entry into the cached list and detail, then refetch in the background. */
export function useCacheWishlistItem() {
  const qc = useQueryClient()
  return (entry: WishlistItem) => {
    qc.setQueryData(wishlistKeys.detail(entry.id), entry)
    qc.setQueryData<WishlistItem[]>(wishlistKeys.list(), (list) =>
      list ? (list.some((e) => e.id === entry.id) ? list.map((e) => (e.id === entry.id ? entry : e)) : [entry, ...list]) : list,
    )
    void qc.invalidateQueries({ queryKey: wishlistKeys.list() })
  }
}

export function useSetPurchased() {
  const cache = useCacheWishlistItem()
  return useMutation({
    mutationFn: ({ entry, purchased }: { entry: WishlistItem; purchased: boolean }) => setPurchased(entry.id, purchased),
    onSuccess: (entry) => {
      cache(entry)
      // Marking as bought is confirmed by the screen (it offers to add the piece to the wardrobe).
      if (entry.purchase_status === 'wanted') toast.success(`${entry.name} is back on your wishlist`)
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useDeleteWishlistItem() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: deleteWishlistItem,
    onSuccess: (_, entry) => {
      qc.setQueryData<WishlistItem[]>(wishlistKeys.list(), (list) => list?.filter((e) => e.id !== entry.id))
      qc.removeQueries({ queryKey: wishlistKeys.detail(entry.id) })
      toast.success(`${entry.name} removed from your wishlist`)
    },
    onError: (e) => toast.error(e.message),
  })
}
