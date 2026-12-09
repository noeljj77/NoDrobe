import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/app/providers/AuthProvider'
import { useOfflineData } from '@/app/providers/OfflineDataProvider'
import { SplashScreen } from './SplashScreen'

/** Protects the app: signed-out visitors go to the sign-in screen. */
export function RequireAuth() {
  const { status, isRecovery } = useAuth()
  const { ready } = useOfflineData()
  const location = useLocation()
  if (status === 'loading' || (status === 'signed_in' && !ready)) return <SplashScreen />
  if (status === 'signed_out') {
    return <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  }
  if (isRecovery) return <Navigate to="/update-password" replace />
  return <Outlet />
}

/** Sign-in screens: signed-in users are sent into the app. */
export function RedirectIfSignedIn() {
  const { status, isRecovery } = useAuth()
  const location = useLocation()
  if (status === 'loading') return <SplashScreen />
  if (status === 'signed_in' && !isRecovery) {
    const from = (location.state as { from?: string } | null)?.from
    return <Navigate to={from && from.startsWith('/') ? from : '/'} replace />
  }
  return <Outlet />
}
