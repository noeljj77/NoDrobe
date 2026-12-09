import { useState } from 'react'
import { Link } from 'react-router'
import { WashingMachine, X } from 'lucide-react'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useClothingItems } from '@/features/clothing/hooks'
import { useLaundryReminder } from '@/features/laundry/hooks'
import { reminderCount } from '@/features/laundry/laundry'

const DISMISS_KEY = 'nodrobe.laundry.dismissed'

/** In-app only (no push notifications): shown on Home when the reminder is on and the laundry has piled up. */
export function LaundryReminderBanner() {
  const { data: items } = useClothingItems()
  const { data: reminder } = useLaundryReminder()
  const today = toDateKey(new Date())
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === today
    } catch {
      return false
    }
  })
  const count = items && reminder ? reminderCount(items, reminder) : 0
  if (!count || dismissed) return null

  return (
    <div role="status" className="mb-8 flex items-center gap-3 rounded-2xl border border-line bg-surface py-3 pr-2 pl-4">
      <WashingMachine className="size-5 shrink-0" strokeWidth={1.5} aria-hidden />
      <Link to="/laundry" className="min-w-0 flex-1 text-[15px] underline-offset-4 active:underline">
        Time for a wash: {count} pieces are in the laundry.
      </Link>
      <button
        type="button"
        aria-label="Dismiss for today"
        className="flex size-9 shrink-0 items-center justify-center rounded-full text-muted active:bg-well"
        onClick={() => {
          setDismissed(true)
          try {
            localStorage.setItem(DISMISS_KEY, today)
          } catch {
            /* dismissed for this visit only */
          }
        }}
      >
        <X className="size-4" aria-hidden />
      </button>
    </div>
  )
}
