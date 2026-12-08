import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { OfflineIndicator } from './OfflineIndicator'
import { SplashScreen } from './SplashScreen'

/** Full-screen layout for signed-out screens: no tab bar. */
export function AuthLayout() {
  return (
    <div className="pt-safe pb-safe pl-safe pr-safe min-h-dvh">
      <OfflineIndicator />
      <main className="mx-auto flex min-h-dvh max-w-md flex-col">
        <Suspense fallback={<SplashScreen />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
