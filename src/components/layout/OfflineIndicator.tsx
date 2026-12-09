import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { AlertCircle, CloudOff, RefreshCw } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'
import { useOutbox } from '@/services/offline/outbox'

const plural = (n: number) => (n === 1 ? '1 change' : `${n} changes`)

/** True once `on` has stayed true for `ms` (so quick syncs don't flash a banner). */
function useAfter(on: boolean, ms: number) {
  const [shown, setShown] = useState(false)
  useEffect(() => {
    if (!on) return
    const t = setTimeout(() => setShown(true), ms)
    return () => {
      clearTimeout(t)
      setShown(false)
    }
  }, [on, ms])
  return on && shown
}

/**
 * Sync status, shown only when there's something to say: offline, changes
 * waiting to sync, or changes that couldn't sync (tap to review).
 */
export function OfflineIndicator() {
  const online = useOnlineStatus()
  const outbox = useOutbox()
  const waiting = outbox.filter((e) => e.status === 'pending').length
  const issues = outbox.length - waiting
  const slowSync = useAfter(online && waiting > 0, 1500)

  let content: { icon: typeof CloudOff; text: string; to?: string } | null = null
  if (issues > 0) content = { icon: AlertCircle, text: `${plural(issues)} couldn't sync. Review`, to: '/settings/offline' }
  else if (!online) content = { icon: CloudOff, text: waiting ? `Offline · ${plural(waiting)} waiting to sync` : "You're offline. Showing what's saved on this phone." }
  else if (slowSync) content = { icon: RefreshCw, text: `Syncing ${plural(waiting)}…` }
  if (!content) return null

  const Icon = content.icon
  const pill = 'mt-2 inline-flex animate-fade-in items-center gap-2 rounded-full bg-ink px-4 py-2 text-[13px] text-on-ink shadow-float'
  return (
    <div role="status" className="pt-safe pointer-events-none fixed inset-x-0 top-0 z-50 flex justify-center px-4 lg:pl-28">
      {content.to ? (
        <Link to={content.to} className={`${pill} pointer-events-auto`}>
          <Icon className="size-4" strokeWidth={1.75} aria-hidden />
          {content.text}
        </Link>
      ) : (
        <p className={pill}>
          <Icon className="size-4" strokeWidth={1.75} aria-hidden />
          {content.text}
        </p>
      )}
    </div>
  )
}
