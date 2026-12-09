import { useEffect } from 'react'
import { useQueryClient, type QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getOutbox, loadOutbox, syncOutbox, unloadOutbox } from '@/services/offline/outbox'
import { applyChange } from './apply'

let requested: (() => void) | null = null

/** Ask the engine to send waiting changes now (after queuing one). */
export function requestSync() {
  requested?.()
}

/** Everything the queued changes can touch: refetched once they're on the server. */
function refreshAfterSync(client: QueryClient) {
  void client.invalidateQueries({ queryKey: ['clothing'] })
  void client.invalidateQueries({ queryKey: ['outfits'] })
  void client.invalidateQueries({ queryKey: ['calendar'] })
}

/**
 * Runs while a user is signed in: loads their queued changes, and sends them
 * on start, when the connection returns, when the app comes back to the
 * foreground, and whenever a change is queued.
 */
export function useSyncEngine(userId: string | null, ready: boolean, onIssue: () => void) {
  const client = useQueryClient()

  useEffect(() => {
    if (!userId || !ready) return
    let active = true

    const run = async (reconnected = false) => {
      if (!active || !navigator.onLine) return
      const hadWaiting = getOutbox().some((e) => e.status === 'pending')
      const summary = await syncOutbox(applyChange)
      if (!active) return
      // Refetch only once nothing is waiting, so server data can't replace changes still queued.
      const waiting = getOutbox().some((e) => e.status === 'pending')
      if (summary.done > 0 && !waiting) refreshAfterSync(client)
      // Nothing refetches on reconnect by itself (so stale server data can't flash
      // over changes still waiting); once the queue is sent, refresh everything.
      if (reconnected && !summary.interrupted && !waiting) void client.invalidateQueries()
      if (summary.failed + summary.conflicts > 0) {
        const n = summary.failed + summary.conflicts
        toast.error(n === 1 ? "A change couldn't be synced" : `${n} changes couldn't be synced`, {
          description: summary.conflicts ? 'It was changed on another device too. Choose which to keep.' : undefined,
          action: { label: 'Review', onClick: onIssue },
        })
      } else if (hadWaiting && summary.done > 0 && reconnected) {
        toast.success(summary.done === 1 ? 'Your offline change is synced' : `${summary.done} offline changes synced`)
      }
    }

    requested = () => void run()
    const onOnline = () => void run(true)
    const onVisible = () => document.visibilityState === 'visible' && void run()
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onVisible)
    // On start, saved data was restored: refresh it all once the queue is sent.
    void loadOutbox(userId).then(() => run(true))

    return () => {
      active = false
      requested = null
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onVisible)
      unloadOutbox()
    }
  }, [client, userId, ready, onIssue])
}
