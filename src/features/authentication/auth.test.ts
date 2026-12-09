import { describe, expect, it } from 'vitest'
import { describeAuthError } from './authErrors'
import { createAccountSchema, signInSchema, updatePasswordSchema } from './schemas'

describe('auth schemas', () => {
  it('validates sign in', () => {
    expect(signInSchema.safeParse({ email: ' me@example.com ', password: 'x' }).success).toBe(true)
    expect(signInSchema.safeParse({ email: 'nope', password: 'x' }).success).toBe(false)
    expect(signInSchema.safeParse({ email: 'me@example.com', password: '' }).success).toBe(false)
  })

  it('trims the email', () => {
    const r = signInSchema.parse({ email: '  me@example.com ', password: 'x' })
    expect(r.email).toBe('me@example.com')
  })

  it('requires matching passwords of 8+ characters for a new account', () => {
    const base = { displayName: 'Noel', email: 'me@example.com' }
    expect(createAccountSchema.safeParse({ ...base, password: 'short', confirmPassword: 'short' }).success).toBe(false)
    const mismatch = createAccountSchema.safeParse({ ...base, password: 'longenough', confirmPassword: 'different1' })
    expect(mismatch.success).toBe(false)
    if (!mismatch.success) expect(mismatch.error.issues[0]?.path).toEqual(['confirmPassword'])
    expect(createAccountSchema.safeParse({ ...base, password: 'longenough', confirmPassword: 'longenough' }).success).toBe(true)
  })

  it('allows an empty display name', () => {
    expect(
      createAccountSchema.safeParse({ displayName: '', email: 'me@example.com', password: 'longenough', confirmPassword: 'longenough' })
        .success,
    ).toBe(true)
  })

  it('validates a password update', () => {
    expect(updatePasswordSchema.safeParse({ password: 'newpassword', confirmPassword: 'newpassword' }).success).toBe(true)
    expect(updatePasswordSchema.safeParse({ password: 'newpassword', confirmPassword: 'other' }).success).toBe(false)
  })
})

describe('describeAuthError', () => {
  it('maps known codes', () => {
    expect(describeAuthError({ code: 'invalid_credentials', message: 'Invalid login credentials' })).toMatch(/don't match/)
    expect(describeAuthError({ code: 'signup_disabled' })).toMatch(/turned off/)
    expect(describeAuthError({ code: 'over_email_send_rate_limit' })).toMatch(/Too many attempts/)
  })
  it('maps network failures', () => {
    expect(describeAuthError(new TypeError('Failed to fetch'))).toMatch(/connection/)
  })
  it('falls back to the original message', () => {
    expect(describeAuthError(new Error('Something specific'))).toBe('Something specific')
  })
})

describe('Google sign-in errors', async () => {
  const { readOAuthError } = await import('./google')
  it('is quiet when there is no error', () => {
    expect(readOAuthError('#access_token=abc', '')).toBeNull()
    expect(readOAuthError('', '')).toBeNull()
  })
  it('explains a Google account that is not the owner', () => {
    expect(readOAuthError('#error=access_denied&error_code=signup_disabled&error_description=Signups+not+allowed+for+this+instance', '')).toMatch(/isn't linked to NoDrobe/)
    expect(readOAuthError('', '?error=server_error&error_description=Signups%20not%20allowed%20for%20this%20instance')).toMatch(/isn't linked/)
  })
  it('handles a cancelled sign-in and other errors', () => {
    expect(readOAuthError('#error=access_denied', '')).toBe('Google sign-in was cancelled.')
    expect(readOAuthError('#error=server_error&error_description=Too+many+requests', '')).toMatch(/Too many attempts/)
  })
})
