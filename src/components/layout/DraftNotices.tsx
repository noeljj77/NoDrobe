import { CloudOff, History } from 'lucide-react'
import { useOnlineStatus } from '@/hooks/useOnlineStatus'

/** Shown when a form reopens with input the user hadn't saved. */
export function DraftRestoredNotice({ onStartOver }: { onStartOver: () => void }) {
  return (
    <div role="status" className="mb-6 flex items-start gap-3 rounded-2xl bg-well px-4 py-3 text-[14px] leading-relaxed">
      <History className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="flex-1">You hadn't finished this, so it was kept on this phone.</p>
      <button type="button" onClick={onStartOver} className="shrink-0 font-medium underline underline-offset-4">
        Start over
      </button>
    </div>
  )
}

/** Above a save button that needs a connection. */
export function OfflineSaveHint() {
  const online = useOnlineStatus()
  if (online) return null
  return (
    <p className="mb-2 flex items-center justify-center gap-1.5 text-center text-[13px] text-muted">
      <CloudOff className="size-3.5" aria-hidden />
      Offline. What you've entered is kept on this phone.
    </p>
  )
}
