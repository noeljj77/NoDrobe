/**
 * Turn Supabase Auth errors into messages that say what happened and what to do.
 * Matches on the stable `code` first, then on known message fragments.
 */
export function describeAuthError(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : ''
  const message = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  const has = (s: string) => message.toLowerCase().includes(s)

  if (code === 'invalid_credentials' || has('invalid login credentials')) {
    return "That email and password don't match. Check both and try again."
  }
  if (code === 'email_not_confirmed' || has('email not confirmed')) {
    return 'Confirm your email first. Open the link in the email NoDrobe sent you.'
  }
  if (code === 'user_already_exists' || code === 'email_exists' || has('already registered')) {
    return 'An account with this email already exists. Sign in instead.'
  }
  if (code === 'signup_disabled' || has('signups not allowed')) {
    return 'New accounts are turned off for this NoDrobe. Sign in with the owner account.'
  }
  if (code === 'weak_password' || has('password should')) {
    return message || 'Choose a stronger password.'
  }
  if (code === 'same_password') {
    return 'Choose a password different from your current one.'
  }
  if (code.startsWith('over_') || has('rate limit') || has('too many')) {
    return 'Too many attempts. Wait a minute, then try again.'
  }
  if (code === 'session_not_found' || code === 'session_expired' || has('auth session missing')) {
    return 'This link has expired. Request a new password reset email.'
  }
  if (has('failed to fetch') || has('network') || has('load failed')) {
    return "Can't reach the NoDrobe server. Check your connection and try again."
  }
  return message || 'Something went wrong. Try again.'
}
