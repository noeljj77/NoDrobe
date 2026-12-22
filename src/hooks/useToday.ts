import { useSyncExternalStore } from 'react'
import { toDateKey } from '@/features/calendar/calendarGrid'

const EVENTS = ['focus', 'pageshow'] as const

function subscribe(check: () => void) {
  const timer = setInterval(check, 30_000)
  document.addEventListener('visibilitychange', check)
  for (const e of EVENTS) window.addEventListener(e, check)
  return () => {
    clearInterval(timer)
    document.removeEventListener('visibilitychange', check)
    for (const e of EVENTS) window.removeEventListener(e, check)
  }
}

/** Today as yyyy-MM-dd. Moves on by itself at midnight, or when the app is opened again the next day. */
export function useToday(): string {
  return useSyncExternalStore(subscribe, () => toDateKey(new Date()))
}
