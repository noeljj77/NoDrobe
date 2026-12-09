import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { clothingKeys } from '@/features/clothing/hooks'
import type { ClothingItem } from '@/features/clothing/types'
import { getSetting, saveSetting } from '@/features/settings/api'
import { getSupabase } from '@/services/supabase/client'
import type { Database } from '@/types/database'
import { LAUNDRY_REMINDER_KEY, parseReminder, type LaundryReminder } from './laundry'

type LaundryStatus = Database['public']['Enums']['laundry_status']

async function setLaundryStatus(ids: string[], status: LaundryStatus): Promise<void> {
  const { error } = await getSupabase().from('clothing_items').update({ laundry_status: status }).in('id', ids)
  if (error) throw new Error(`Couldn't update laundry: ${error.message}`)
}

const MESSAGES: Record<LaundryStatus, (n: number) => string> = {
  clean: (n) => (n === 1 ? 'Marked clean' : `${n} pieces marked clean`),
  in_laundry: (n) => (n === 1 ? 'Moved to the laundry' : `${n} pieces moved to the laundry`),
  worn: () => 'Marked worn',
}

/** Change several pieces' laundry status at once, updating the list instantly. */
export function useSetLaundry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: ({ ids, status }: { ids: string[]; status: LaundryStatus }) => setLaundryStatus(ids, status),
    onMutate: async ({ ids, status }) => {
      await qc.cancelQueries({ queryKey: clothingKeys.list() })
      const prev = qc.getQueryData<ClothingItem[]>(clothingKeys.list())
      if (prev) qc.setQueryData(clothingKeys.list(), prev.map((i) => (ids.includes(i.id) ? { ...i, laundry_status: status, updated_at: new Date().toISOString() } : i)))
      return { prev }
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(clothingKeys.list(), ctx.prev)
      toast.error(e.message)
    },
    onSuccess: (_d, { ids, status }) => toast.success(MESSAGES[status](ids.length)),
    onSettled: () => qc.invalidateQueries({ queryKey: clothingKeys.all }),
  })
}

const reminderKey = ['settings', LAUNDRY_REMINDER_KEY] as const

export function useLaundryReminder() {
  return useQuery({ queryKey: reminderKey, queryFn: async () => parseReminder(await getSetting(LAUNDRY_REMINDER_KEY)), staleTime: 10 * 60_000 })
}

export function useSaveLaundryReminder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (value: LaundryReminder) => saveSetting(LAUNDRY_REMINDER_KEY, { ...value }),
    onMutate: (value) => {
      const prev = qc.getQueryData<LaundryReminder>(reminderKey)
      qc.setQueryData(reminderKey, value)
      return { prev }
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(reminderKey, ctx?.prev)
      toast.error(e.message)
    },
  })
}
