import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { confirmChange, findItem, patchItems, queueFieldChange } from '@/features/sync/changes'
import { getSetting, saveSetting } from '@/features/settings/api'
import type { Database } from '@/types/database'
import { LAUNDRY_REMINDER_KEY, parseReminder, type LaundryReminder } from './laundry'

type LaundryStatus = Database['public']['Enums']['laundry_status']

const MESSAGES: Record<LaundryStatus, (n: number) => string> = {
  clean: (n) => (n === 1 ? 'Marked clean' : `${n} pieces marked clean`),
  in_laundry: (n) => (n === 1 ? 'Moved to the laundry' : `${n} pieces moved to the laundry`),
  worn: () => 'Marked worn',
}

/** Change several pieces' laundry status at once: shown instantly, queued, works offline. */
export function useSetLaundry() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: LaundryStatus }) => {
      for (const id of ids) {
        const item = findItem(qc, id)
        if (item) await queueFieldChange({ table: 'clothing_items', id, label: item.name }, 'laundry_status', item.laundry_status, status)
      }
      patchItems(qc, ids, () => ({ laundry_status: status }))
    },
    onSuccess: (_d, { ids, status }) => confirmChange(MESSAGES[status](ids.length)),
    onError: (e) => toast.error(e.message),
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
