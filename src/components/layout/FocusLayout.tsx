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
      <header className="pt-safe sticky top-0 z-30 border-b border-line/60 bg-bar backdrop-blur-xl backdrop-saturate-[1.8]">
        <div className="flex h-14 items-center gap-2 px-3">
          <IconButton label={closeLabel} onClick={onClose}>
            <X className="size-5" strokeWidth={1.5} />
          </IconButton>
          <h1 className="text-[17px] font-semibold tracking-[-0.01em]">{title}</h1>
        </div>
      </header>
      <main className="flex-1 animate-rise px-5 pt-4 pb-8">{children}</main>
      {footer && (
        <div className="sticky bottom-0 z-30 border-t border-line/60 bg-bar px-5 pt-3 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur-xl backdrop-saturate-[1.8]">
          {footer}
        </div>
      )}
    </div>
  )
}
