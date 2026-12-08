import { CloudOff } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

export function OfflineIndicator() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <div
      role="status"
      className="pt-safe pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 lg:pl-28"
    >
      <p className="mt-2 inline-flex animate-fade-in items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] text-on-ink shadow-float">
        <CloudOff className="size-4" strokeWidth={1.75} aria-hidden />
        You're offline. Changes can't be saved until you reconnect.
      </p>
    </div>
  )
}
