import type { ReactNode } from 'react'
import { Toaster } from 'sonner'
import { ErrorBoundary } from '@/components/common'
import { QueryProvider } from './QueryProvider'
import { ThemeProvider, useTheme } from './ThemeProvider'
import { AuthProvider } from './AuthProvider'
import { OfflineDataProvider } from './OfflineDataProvider'
import { supabaseConfig } from '@/services/supabase/client'

function ThemedToaster() {
  const { resolved } = useTheme()
  return (
    <Toaster
      theme={resolved}
      position="top-center"
      offset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
      mobileOffset={{ top: 'calc(env(safe-area-inset-top) + 12px)' }}
      toastOptions={{
        classNames: {
          toast: '!rounded-2xl !border-line !bg-surface !text-text !shadow-float !font-sans',
          description: '!text-muted',
          actionButton: '!rounded-full !bg-ink !text-on-ink',
        },
      }}
    />
  )
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <QueryProvider>
          {supabaseConfig.ok ? (
            <AuthProvider>
              <OfflineDataProvider>{children}</OfflineDataProvider>
            </AuthProvider>
          ) : children}
          <ThemedToaster />
        </QueryProvider>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
