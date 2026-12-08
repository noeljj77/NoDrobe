import { Suspense, type ReactNode } from 'react'
import { Outlet } from 'react-router'
import { X } from 'lucide-react'
import { IconButton } from '@/components/common'
import { OfflineIndicator } from './OfflineIndicator'
import { PageSkeleton } from './PageSkeleton'

/** Full-screen task layout (add/edit): no tab bar, so the task has the user's full attention. */
export function FocusLayout() {
  return (
    <div className="pl-safe pr-safe min-h-dvh">
      <OfflineIndicator />
      <Suspense fallback={<PageSkeleton />}>
        <Outlet />
      </Suspense>
    </div>
  )
}

interface FocusScreenProps {
  title: string
  onClose: () => void
  closeLabel?: string
  footer?: ReactNode
  children: ReactNode
}

export function FocusScreen({ title, onClose, closeLabel = 'Close', footer, children }: FocusScreenProps) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="pt-safe sticky top-0 z-30 bg-bg/90 backdrop-blur-xl">
        <div className="flex h-14 items-center gap-2 px-3">
          <IconButton label={closeLabel} onClick={onClose}>
            <X className="size-5" strokeWidth={1.5} />
          </IconButton>
          <h1 className="font-display text-xl tracking-[-0.01em]">{title}</h1>
        </div>
      </header>
      <main className="flex-1 px-5 pt-2 pb-8">{children}</main>
      {footer && (
        <div className="sticky bottom-0 z-30 border-t border-line bg-bg/90 px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur-xl">
          {footer}
        </div>
      )}
    </div>
  )
}
