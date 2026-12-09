import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, TextField } from '@/components/common'
import { describeAuthError } from '@/features/authentication/authErrors'
import { googleSignInEnabled, oauthRedirectError, signInWithGoogle } from '@/features/authentication/google'
import { signInSchema, type SignInValues } from '@/features/authentication/schemas'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { AuthHeader, FormError } from './AuthHeader'

export function SignInPage() {
  useDocumentTitle('Sign in')
  const [formError, setFormError] = useState<string | null>(oauthRedirectError)
  const [google, setGoogle] = useState(false)

  const continueWithGoogle = async () => {
    setFormError(null)
    setGoogle(true)
    try {
      await signInWithGoogle() // leaves for Google's sign-in page
    } catch (e) {
      setGoogle(false)
      setFormError(describeAuthError(e))
    }
  }
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInValues>({ resolver: zodResolver(signInSchema), defaultValues: { email: '', password: '' } })

  const onSubmit = handleSubmit(async (values) => {
    setFormError(null)
    const { error } = await getSupabase().auth.signInWithPassword(values)
    // On success the auth listener updates the session and the guard redirects.
    if (error) setFormError(describeAuthError(error))
  })

  return (
    <div className="flex flex-1 flex-col px-6">
      <AuthHeader />
      {googleSignInEnabled && (
        <>
          <Button variant="secondary" size="lg" fullWidth loading={google} icon={<GoogleMark />} onClick={() => void continueWithGoogle()}>
            Continue with Google
          </Button>
          <p className="my-5 flex items-center gap-3 text-[13px] text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">or with email</p>
        </>
      )}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        <TextField
          label="Email"
          type="email"
          autoComplete="username"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.email?.message}
          {...register('email')}
        />
        <TextField
          label="Password"
          revealable
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <Button type="submit" size="lg" fullWidth loading={isSubmitting} className="mt-2">
          Sign in
        </Button>
        <Link to="/forgot-password" className="self-center py-2 text-sm text-muted underline-offset-4 active:text-text">
          Forgot your password?
        </Link>
      </form>

      <footer className="mt-auto flex flex-col items-center gap-1 pt-10 pb-6 text-sm text-muted">
        <Link to="/create-account" className="py-1.5 underline-offset-4 active:text-text">
          Setting up NoDrobe? Create the owner account
        </Link>
        <Link to="/install" className="py-1.5 underline-offset-4 active:text-text">
          Install on iPhone
        </Link>
      </footer>
    </div>
  )
}

/** Google's "G" mark, in its own colours (as Google's sign-in guidelines ask). */
function GoogleMark() {
  return (
    <svg viewBox="0 0 48 48" className="size-[18px]" aria-hidden>
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}
