import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useCategories, useClothingItems } from '@/features/clothing/hooks'
import { outfitKeys, useOutfits } from '@/features/outfits/hooks'
import { listRecentlyWornOutfitIds } from '@/features/outfits/api'
import { comboKey, toCandidates, type History } from '@/services/recommendation/engine'
import { clearRecommendationHistory, linkRecommendationToOutfit, listRecommendationHistory, logRecommendation } from './api'
import { confirmChange, findItem, queueChange, showWear } from '@/features/sync/changes'

export const discoverKeys = {
  all: ['discover'] as const,
  history: () => ['discover', 'history'] as const,
}

export function useRecommendationHistory() {
  return useQuery({ queryKey: discoverKeys.history(), queryFn: () => listRecommendationHistory() })
}

/** Everything the engine needs: candidates and history, built from cached queries. */
export function useDiscoverData() {
  const items = useClothingItems()
  const { data: categories, index, isPending: categoriesPending } = useCategories()
  const outfits = useOutfits()
  const history = useRecommendationHistory()
  const worn = useQuery({ queryKey: [...outfitKeys.recentlyWorn(), 20], queryFn: () => listRecentlyWornOutfitIds(20) })

  const candidates = useMemo(() => (items.data && categories ? toCandidates(items.data, index) : []), [items.data, categories, index])

  const engineHistory = useMemo<History>(() => {
    const byId = new Map((outfits.data ?? []).map((o) => [o.id, o]))
    const keyOf = (ids: string[]) => comboKey(ids)
    return {
      generated: new Set((history.data ?? []).map((r) => r.combination_key)),
      worn: new Set((worn.data ?? []).flatMap((id) => (byId.get(id) ? [keyOf(byId.get(id)!.outfit_items.map((i) => i.clothing_item_id))] : []))),
      saved: new Map((outfits.data ?? []).map((o) => [keyOf(o.outfit_items.map((i) => i.clothing_item_id)), o.name])),
    }
  }, [history.data, outfits.data, worn.data])

  return {
    candidates,
    history: engineHistory,
    items: items.data ?? [],
    isPending: items.isPending || categoriesPending,
    error: items.error,
  }
}

export function useLogRecommendation() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: logRecommendation,
    // History only improves variety; a failed write must never interrupt the user.
    onSuccess: () => void qc.invalidateQueries({ queryKey: discoverKeys.history() }),
  })
}

export function useLinkRecommendation() {
  return useMutation({ mutationFn: ({ historyId, outfitId }: { historyId: string; outfitId: string }) => linkRecommendationToOutfit(historyId, outfitId) })
}

export function useClearRecommendationHistory() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: clearRecommendationHistory,
    onSuccess: () => {
      toast.success('Suggestion history cleared')
      void qc.invalidateQueries({ queryKey: discoverKeys.history() })
    },
    onError: (e) => toast.error(e.message),
  })
}

/** Log a suggestion's pieces as worn today (works offline: queued and shown at once). */
export function useMarkItemsWorn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ itemIds, wornOn }: { itemIds: string[]; wornOn: string }) => {
      const names = itemIds.map((id) => findItem(qc, id)?.name).filter((n): n is string => !!n)
      await queueChange({ kind: 'wear-items', itemIds, wornOn, setStatus: 'worn', label: names.length === 1 ? names[0]! : `${itemIds.length} pieces` })
      showWear(qc, itemIds, wornOn, null, true)
    },
    onSuccess: () => confirmChange('Logged as worn today'),
    onError: (e) => toast.error(e.message),
  })
}
