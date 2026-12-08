import { useEffect } from 'react'
import { toast } from 'sonner'
import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Registers the service worker. When a new version is deployed the user is
 * asked before reloading, so an update never wipes an unsaved form.
 */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError(error: unknown) {
      console.error('Service worker registration failed:', error instanceof Error ? error.message : error)
    },
  })

  useEffect(() => {
    if (!needRefresh) return
    toast('A new version of NoDrobe is ready', {
      id: 'sw-update',
      duration: Infinity,
      action: { label: 'Reload', onClick: () => void updateServiceWorker(true) },
    })
  }, [needRefresh, updateServiceWorker])

  useEffect(() => {
    if (!offlineReady) return
    toast('NoDrobe can now open without a connection', { id: 'sw-offline-ready' })
    setOfflineReady(false)
  }, [offlineReady, setOfflineReady])

  return null
}
