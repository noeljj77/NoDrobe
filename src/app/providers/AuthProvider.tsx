import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import { clearOfflineData } from '@/services/offline/clear'
import { getSupabase } from '@/services/supabase/client'
import { flushProblems } from '@/services/problems/report'
import { resetBatch } from '@/features/clothing/batch'

export type AuthStatus = 'loading' | 'signed_in' | 'signed_out'

interface AuthContextValue {
  status: AuthStatus
  session: Session | null
  user: User | null
  /** True after the user arrives from a password-reset email link. */
  isRecovery: boolean
  clearRecovery: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>('loading')
  const [isRecovery, setIsRecovery] = useState(false)

  useEffect(() => {
    const supabase = getSupabase()
    let active = true

    supabase.auth.getSession().then(({ data, error }) => {
      if (!active) return
      if (error) console.error('Could not restore session:', error.message)
      setSession(data.session)
      setStatus(data.session ? 'signed_in' : 'signed_out')
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next)
      setStatus(next ? 'signed_in' : 'signed_out')
      if (event === 'PASSWORD_RECOVERY') setIsRecovery(true)
      if (event === 'SIGNED_OUT') {
        queryClient.clear()
        resetBatch()
      }
      if (event === 'SIGNED_IN') void flushProblems() // anything noted before signing in
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [queryClient])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      isRecovery,
      clearRecovery: () => setIsRecovery(false),
      signOut: async () => {
        const userId = session?.user.id
        // Only this device: the owner stays signed in on their other ones.
        const { error } = await getSupabase().auth.signOut({ scope: 'local' })
        if (error) throw error
        // This device shouldn't keep a signed-out user's wardrobe.
        if (userId) await clearOfflineData(userId)
      },
    }),
    [status, session, isRecovery],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
