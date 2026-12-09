import { useMemo } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { clothingKeys, useCategories, useClothingItems } from '@/features/clothing/hooks'
import { outfitKeys, useOutfits } from '@/features/outfits/hooks'
import { listRecentlyWornOutfitIds } from '@/features/outfits/api'
import { comboKey, toCandidates, type History } from '@/services/recommendation/engine'
import { clearRecommendationHistory, linkRecommendationToOutfit, listRecommendationHistory, logRecommendation, markItemsWorn } from './api'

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

export function useMarkItemsWorn() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemIds, wornOn }: { itemIds: string[]; wornOn: string }) => markItemsWorn(itemIds, wornOn),
    onSuccess: (created) => {
      toast.success(created > 0 ? 'Logged as worn today' : 'Already logged for today')
      void qc.invalidateQueries({ queryKey: clothingKeys.all })
      void qc.invalidateQueries({ queryKey: ['calendar'] })
    },
    onError: (e) => toast.error(e.message),
  })
}
