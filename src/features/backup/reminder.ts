import { useQuery, useQueryClient } from '@tanstack/react-query'
import { getSetting, saveSetting } from '@/features/settings/api'

/** When the last full backup was saved, kept with the account so every device knows. */
export const LAST_BACKUP_KEY = 'backup.last'
const key = ['settings', LAST_BACKUP_KEY] as const

/** A gentle monthly nudge. */
export const REMIND_AFTER_DAYS = 30
/** A new wardrobe gets two weeks before the first nudge. */
const FIRST_AFTER_DAYS = 14

export function parseLastBackup(value: unknown): string | null {
  return value && typeof value === 'object' && 'at' in value && typeof value.at === 'string' && !Number.isNaN(Date.parse(value.at)) ? value.at : null
}

/**
 * Whether to suggest a backup: only once there's something worth keeping, and only if the last
 * backup (or, without one, the first piece added) is long enough ago. Returns how long, or null.
 */
export function backupDue(input: { lastBackup: string | null; firstAdded: string | null; now: number }): { days: number; never: boolean } | null {
  const { lastBackup, firstAdded, now } = input
  if (!firstAdded) return null
  const days = (iso: string) => Math.floor((now - Date.parse(iso)) / 86_400_000)
  if (lastBackup) return days(lastBackup) >= REMIND_AFTER_DAYS ? { days: days(lastBackup), never: false } : null
  return days(firstAdded) >= FIRST_AFTER_DAYS ? { days: days(firstAdded), never: true } : null
}

export function useLastBackup() {
  return useQuery({ queryKey: key, queryFn: async () => parseLastBackup(await getSetting(LAST_BACKUP_KEY)), staleTime: 10 * 60_000 })
}

/** Note a finished backup. Never fails the backup itself. */
export function useNoteBackup() {
  const qc = useQueryClient()
  return async () => {
    const at = new Date().toISOString()
    qc.setQueryData(key, at)
    await saveSetting(LAST_BACKUP_KEY, { at }).catch(() => {})
  }
}
