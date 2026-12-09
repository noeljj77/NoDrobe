import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useSyncEngine } from '@/features/sync/engine'
import { restoreQueries, startPersisting } from '@/services/offline/persist'
import { useAuth } from './AuthProvider'

interface OfflineDataValue {
  /** False while this user's saved data is being restored (show the splash, briefly). */
  ready: boolean
  /** When the restored data was saved on this device, if any was restored. */
  restoredFrom: number | null
}

/** Where changes that couldn't sync are reviewed (imported lazily: the router imports the app's pages). */
const openSyncReview = () => void import('@/app/router').then(({ router }) => router.navigate('/settings/offline'))

const OfflineDataContext = createContext<OfflineDataValue>({ ready: true, restoredFrom: null })

/**
 * Keeps each signed-in user's wardrobe data on the device (IndexedDB) so it
 * can be read offline, and restores it on start. Data is per user and is
 * removed on sign-out (see AuthProvider.signOut).
 */
export function OfflineDataProvider({ children }: { children: ReactNode }) {
  const client = useQueryClient()
  const { user } = useAuth()
  const userId = user?.id ?? null
  const [state, setState] = useState<{ userId: string | null; restoredFrom: number | null }>({ userId: null, restoredFrom: null })

  useEffect(() => {
    if (!userId) return
    let cancelled = false
    let stop = () => {}
    // Never wait more than a moment: a slow disk shouldn't block the app.
    const timeout = setTimeout(() => !cancelled && setState((s) => (s.userId === userId ? s : { userId, restoredFrom: null })), 1500)
    void restoreQueries(client, userId).then((restoredFrom) => {
      if (cancelled) return
      clearTimeout(timeout)
      setState({ userId, restoredFrom })
      stop = startPersisting(client, userId)
    })
    return () => {
      cancelled = true
      clearTimeout(timeout)
      stop()
    }
  }, [client, userId])

  const value: OfflineDataValue = { ready: !userId || state.userId === userId, restoredFrom: state.userId === userId ? state.restoredFrom : null }
  // Changes made offline are sent once the saved data is back in place.
  useSyncEngine(userId, value.ready && !!userId, openSyncReview)
  return <OfflineDataContext.Provider value={value}>{children}</OfflineDataContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOfflineData(): OfflineDataValue {
  return useContext(OfflineDataContext)
}
