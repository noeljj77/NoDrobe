import { Suspense, type ReactNode } from 'react'
import { Outlet } from 'react-router'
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
  /** Control on the right of the bar. */
  action?: ReactNode
  children: ReactNode
}

export function FocusScreen({ title, onClose, closeLabel = 'Close', footer, action, children }: FocusScreenProps) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col">
      <header className="pt-safe sticky top-0 z-30 border-b border-line/60 bg-bar backdrop-blur-xl backdrop-saturate-[1.8]">
        <div className="grid h-12 grid-cols-[1fr_auto_1fr] items-center gap-2 px-2">
          <button type="button" onClick={onClose} className="h-11 justify-self-start px-2 text-[17px] text-tint active:opacity-50">
            {closeLabel}
          </button>
          <h1 className="truncate text-[17px] font-semibold tracking-[-0.01em]">{title}</h1>
          <div className="justify-self-end">{action}</div>
        </div>
      </header>
      <main tabIndex={-1} className="flex-1 outline-none animate-rise px-5 pt-4 pb-8">{children}</main>
      {footer && (
        <div className="sticky bottom-0 z-30 border-t border-line/60 bg-bar px-5 pt-2.5 pb-[max(env(safe-area-inset-bottom),12px)] backdrop-blur-xl backdrop-saturate-[1.8]">
          {footer}
        </div>
      )}
    </div>
  )
}
