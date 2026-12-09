import { useState, type ReactNode } from 'react'
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query'

// TanStack Query assumes it starts online; an app opened with no signal should
// pause its requests (and show saved data) rather than try and fail.
if (typeof navigator !== 'undefined') onlineManager.setOnline(navigator.onLine)

export function QueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 60_000,
          gcTime: 24 * 60 * 60_000,
          retry: 1,
          refetchOnWindowFocus: false,
          // The sync engine refetches after reconnecting, once changes made offline are sent.
          refetchOnReconnect: false,
        },
        // Changes that can't be made offline fail straight away (with a clear message)
        // instead of waiting silently; supported offline changes go through the outbox.
        mutations: { networkMode: 'always' },
      },
    })
    // Local test builds only: lets end-to-end tests inspect the cache.
    if (import.meta.env.MODE === 'localdb') (window as { __nodrobeQueries?: QueryClient }).__nodrobeQueries = client
    return client
  })
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
