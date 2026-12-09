import { getSupabase } from '@/services/supabase/client'
import { describeAuthError } from './authErrors'

/**
 * Sign in with Google, through Supabase Auth.
 *
 * Shown only when the deployment turns it on (VITE_GOOGLE_SIGN_IN=true) after
 * the Google provider is set up in Supabase: see DEPLOYMENT.md. New accounts
 * stay turned off, so Google signs in the existing owner account (same email);
 * any other Google account is refused with a clear message.
 */
export const googleSignInEnabled = import.meta.env.VITE_GOOGLE_SIGN_IN === 'true'

export async function signInWithGoogle(): Promise<void> {
  const { error } = await getSupabase().auth.signInWithOAuth({
    provider: 'google',
    // Back to the app's start; the session arrives in the URL and is picked up on load.
    options: { redirectTo: `${window.location.origin}/`, queryParams: { prompt: 'select_account' } },
  })
  if (error) throw error
}

/**
 * The error a failed Google sign-in brings back in the address (hash or query),
 * as a message for the sign-in screen; null if there isn't one.
 */
export function readOAuthError(hash: string, search: string): string | null {
  const params = new URLSearchParams(hash.replace(/^#/, ''))
  const query = new URLSearchParams(search)
  const code = params.get('error_code') ?? query.get('error_code') ?? ''
  const error = params.get('error') ?? query.get('error')
  const description = params.get('error_description') ?? query.get('error_description') ?? ''
  if (!error && !description) return null
  if (code === 'signup_disabled' || /signups? not allowed/i.test(description)) {
    return "This Google account isn't linked to NoDrobe. Use the Google account with the same email as your NoDrobe account, or sign in with your email and password."
  }
  if (error === 'access_denied' && !description) return 'Google sign-in was cancelled.'
  return describeAuthError(Object.assign(new Error(description || error || ''), { code }))
}

/** Captured when the app starts; the error is then removed from the address. */
export const oauthRedirectError = (() => {
  if (typeof window === 'undefined') return null
  const message = readOAuthError(window.location.hash, window.location.search)
  if (message) window.history.replaceState(window.history.state, '', window.location.pathname)
  return message
})()
