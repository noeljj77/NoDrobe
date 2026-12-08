import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, TextField } from '@/components/common'
import { describeAuthError } from '@/features/authentication/authErrors'
import { signInSchema, type SignInValues } from '@/features/authentication/schemas'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { AuthHeader, FormError } from './AuthHeader'

export function SignInPage() {
  useDocumentTitle('Sign in')
  const [formError, setFormError] = useState<string | null>(null)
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
