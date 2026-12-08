import { useState } from 'react'
import { Link } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { Button, ButtonLink, TextField } from '@/components/common'
import { describeAuthError } from '@/features/authentication/authErrors'
import { MIN_PASSWORD_LENGTH, createAccountSchema, type CreateAccountValues } from '@/features/authentication/schemas'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { AuthHeader, FormError } from './AuthHeader'

export function CreateAccountPage() {
  useDocumentTitle('Create the owner account')
  const [formError, setFormError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<CreateAccountValues>({
    resolver: zodResolver(createAccountSchema),
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ displayName, email, password }) => {
    setFormError(null)
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: {
        data: displayName ? { display_name: displayName } : {},
        emailRedirectTo: `${window.location.origin}/sign-in`,
      },
    })
    if (error) return setFormError(describeAuthError(error))
    // With email confirmation on, Supabase returns no session until the link is opened.
    if (!data.session) setSentTo(email)
  })

  if (sentTo) {
    return (
      <div className="flex flex-1 flex-col px-6">
        <AuthHeader title="Confirm your email" />
        <MailCheck className="size-8 text-muted" strokeWidth={1.25} aria-hidden />
        <p className="mt-4 text-[15px] leading-relaxed">
          We sent a confirmation link to <strong className="font-medium">{sentTo}</strong>. Open it, then sign in.
        </p>
        <ButtonLink to="/sign-in" variant="secondary" size="lg" fullWidth className="mt-8">
          Go to sign in
        </ButtonLink>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col px-6">
      <AuthHeader
        title="Create the owner account"
        description="NoDrobe is personal. Create your account once, then turn off new sign-ups (see DEPLOYMENT.md)."
      />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        <TextField
          label="Your name"
          hint="Optional. Used in your greeting."
          autoComplete="given-name"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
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
        <TextField
          label="Password"
          revealable
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm password"
          revealable
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" size="lg" fullWidth loading={isSubmitting} className="mt-2">
          Create account
        </Button>
      </form>
      <footer className="mt-auto flex justify-center pt-10 pb-6 text-sm text-muted">
        <Link to="/sign-in" className="py-1.5 underline-offset-4 active:text-text">
          Already have an account? Sign in
        </Link>
      </footer>
    </div>
  )
}
