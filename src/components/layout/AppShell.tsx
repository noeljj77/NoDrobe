import { Suspense } from 'react'
import { Outlet, ScrollRestoration } from 'react-router'
import { BottomNav } from './BottomNav'
import { OfflineIndicator } from './OfflineIndicator'
import { UpdatePrompt } from './UpdatePrompt'
import { PageSkeleton } from './PageSkeleton'
import { useCategories } from '@/features/clothing/hooks'

export function AppShell() {
  // Clothing types are needed on most screens: load them up front, so they're
  // always in the copy kept for offline use.
  useCategories()
  return (
    <div className="pl-safe pr-safe min-h-dvh">
      <OfflineIndicator />
      <main tabIndex={-1} className="outline-none pt-safe pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-16 lg:pl-24">
        <div className="mx-auto max-w-3xl">
          <Suspense fallback={<PageSkeleton />}>
            <Outlet />
          </Suspense>
        </div>
      </main>
      <BottomNav />
      <UpdatePrompt />
      <ScrollRestoration />
    </div>
  )
}
