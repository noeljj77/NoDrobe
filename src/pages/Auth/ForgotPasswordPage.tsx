import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Button, TextField } from '@/components/common'
import { describeAuthError } from '@/features/authentication/authErrors'
import { forgotPasswordSchema, type ForgotPasswordValues } from '@/features/authentication/schemas'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { AuthHeader, FormError } from './AuthHeader'

export function ForgotPasswordPage() {
  useDocumentTitle('Reset password')
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null)
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/update-password`,
    })
    if (error) return setFormError(describeAuthError(error))
    setSentTo(email)
  })

  return (
    <div className="flex flex-1 flex-col px-6">
      <AuthHeader
        title="Reset your password"
        description={sentTo ? undefined : "Enter your email and we'll send you a link to choose a new password."}
      />
      {sentTo ? (
        <p className="text-[15px] leading-relaxed" role="status">
          If an account exists for <strong className="font-medium">{sentTo}</strong>, a reset link is on its way. Open
          it in Safari on this phone to set a new password.
        </p>
      ) : (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
          <FormError message={formError} />
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            error={errors.email?.message}
            {...register('email')}
          />
          <Button type="submit" size="lg" fullWidth loading={isSubmitting} className="mt-2">
            Send reset link
          </Button>
        </form>
      )}
      <footer className="mt-auto flex justify-center pt-10 pb-6 text-sm text-muted">
        <Link to="/sign-in" className="py-1.5 underline-offset-4 active:text-text">
          Back to sign in
        </Link>
      </footer>
    </div>
  )
}
