import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { clothingKeys } from '@/features/clothing/hooks'
import { outfitKeys } from '@/features/outfits/hooks'
import { showWearRemoved } from '@/features/sync/changes'
import { createPlan, deletePlan, getPlan, listPastPlans, listPlansBetween, listUpcomingPlans, listWearBetween, removeWear, updatePlan } from './api'
import type { PlanValues } from './types'

export const calendarKeys = {
  all: ['calendar'] as const,
  range: (from: string, to: string) => ['calendar', 'plans', from, to] as const,
  upcoming: (today: string) => ['calendar', 'upcoming', today] as const,
  past: (today: string) => ['calendar', 'past', today] as const,
  plan: (id: string) => ['calendar', 'plan', id] as const,
  wear: (from: string, to: string) => ['calendar', 'wear', from, to] as const,
}

export function usePlansBetween(from: string, to: string) {
  return useQuery({ queryKey: calendarKeys.range(from, to), queryFn: () => listPlansBetween(from, to), placeholderData: (prev) => prev })
}

export function useWearBetween(from: string, to: string) {
  return useQuery({ queryKey: calendarKeys.wear(from, to), queryFn: () => listWearBetween(from, to), placeholderData: (prev) => prev })
}

export function useUpcomingPlanList(today: string) {
  return useQuery({ queryKey: calendarKeys.upcoming(today), queryFn: () => listUpcomingPlans(today) })
}

export function usePastPlanList(today: string, enabled = true) {
  return useQuery({ queryKey: calendarKeys.past(today), queryFn: () => listPastPlans(today), enabled })
}

export function usePlan(id: string | undefined) {
  return useQuery({ queryKey: calendarKeys.plan(id ?? ''), queryFn: () => getPlan(id!), enabled: !!id })
}

function useInvalidatePlans() {
  const qc = useQueryClient()
  return () => {
    void qc.invalidateQueries({ queryKey: calendarKeys.all })
    // Outfit and item screens show how many upcoming plans use them.
    void qc.invalidateQueries({ queryKey: [...outfitKeys.all, 'plans'] })
    void qc.invalidateQueries({ queryKey: [...clothingKeys.all, 'usage'] })
  }
}

export function useSavePlan() {
  const invalidate = useInvalidatePlans()
  return useMutation({
    mutationFn: ({ id, values }: { id: string | null; values: PlanValues }) => (id ? updatePlan(id, values) : createPlan(values)),
    onSuccess: invalidate,
  })
}

export function useDeletePlan() {
  const invalidate = useInvalidatePlans()
  return useMutation({
    mutationFn: deletePlan,
    onSuccess: () => {
      toast.success('Plan removed')
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
}

export function useRemoveWear() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ itemIds, wornOn }: { itemIds: string[]; wornOn: string }) => removeWear(itemIds, wornOn),
    onSuccess: (_, { itemIds, wornOn }) => {
      toast.success('Removed from wear history')
      showWearRemoved(qc, itemIds, wornOn)
      void qc.invalidateQueries({ queryKey: calendarKeys.all })
      void qc.invalidateQueries({ queryKey: clothingKeys.all })
      void qc.invalidateQueries({ queryKey: outfitKeys.all })
    },
    onError: (e) => toast.error(e.message),
  })
}
