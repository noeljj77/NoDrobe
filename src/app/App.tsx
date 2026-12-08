import { RouterProvider } from 'react-router'
import { SetupRequired } from '@/components/layout/SetupRequired'
import { supabaseConfig } from '@/services/supabase/client'
import { AppProviders } from './providers/AppProviders'
import { router } from './router'

export function App() {
  return (
    <AppProviders>
      {supabaseConfig.ok ? <RouterProvider router={router} /> : <SetupRequired problems={supabaseConfig.problems} />}
    </AppProviders>
  )
}
