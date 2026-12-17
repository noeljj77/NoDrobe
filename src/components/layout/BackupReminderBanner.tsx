import { useState } from 'react'
import { Link } from 'react-router'
import { Archive, X } from 'lucide-react'
import { useClothingItems } from '@/features/clothing/hooks'
import { backupDue, useLastBackup } from '@/features/backup/reminder'
import { restingFor } from '@/features/home/overview'

const SNOOZE_KEY = 'nodrobe.backup.snoozed'
const SNOOZE_DAYS = 7

/** A quiet monthly nudge on Home to keep a copy of the wardrobe. "Not now" waits a week. */
export function BackupReminderBanner() {
  const { data: items } = useClothingItems()
  const { data: lastBackup, isSuccess } = useLastBackup()
  const [now] = useState(() => Date.now())
  const [snoozed, setSnoozed] = useState(() => {
    try {
      return now < Number(localStorage.getItem(SNOOZE_KEY) ?? 0)
    } catch {
      return false
    }
  })
  const firstAdded = items?.length ? items.reduce((min, i) => (i.created_at < min ? i.created_at : min), items[0]!.created_at) : null
  const due = isSuccess && !snoozed ? backupDue({ lastBackup: lastBackup ?? null, firstAdded, now }) : null
  if (!due) return null

  return (
    <div role="status" className="mb-8 flex items-center gap-3 rounded-2xl bg-field py-3 pr-2 pl-4">
      <Archive className="size-5 shrink-0" strokeWidth={1.5} aria-hidden />
      <Link to="/settings/data" className="min-w-0 flex-1 text-[15px] underline-offset-4 active:underline">
        {due.never ? 'Keep a copy of your wardrobe: back it up.' : `Last backup ${restingFor(due.days)} ago. Back up now.`}
      </Link>
      <button
        type="button"
        aria-label="Remind me next week"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-well"
        onClick={() => {
          setSnoozed(true)
          try {
            localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 86_400_000))
          } catch {
            /* snoozed for this visit only */
          }
        }}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}
