import { useEffect } from 'react'
import { RouterProvider } from 'react-router'
import { SetupRequired } from '@/components/layout/SetupRequired'
import { supabaseConfig } from '@/services/supabase/client'
import { AppProviders } from './providers/AppProviders'
import { preloadTabs, router } from './router'

export function App() {
  useEffect(() => {
    const timer = setTimeout(preloadTabs, 2000)
    return () => clearTimeout(timer)
  }, [])
  return (
    <AppProviders>
      {supabaseConfig.ok ? <RouterProvider router={router} /> : <SetupRequired problems={supabaseConfig.problems} />}
    </AppProviders>
  )
}
