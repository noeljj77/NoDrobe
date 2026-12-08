import { useState } from 'react'
import { useNavigate } from 'react-router'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { Button, ButtonLink, TextField } from '@/components/common'
import { SplashScreen } from '@/components/layout/SplashScreen'
import { useAuth } from '@/app/providers/AuthProvider'
import { describeAuthError } from '@/features/authentication/authErrors'
import { MIN_PASSWORD_LENGTH, updatePasswordSchema, type UpdatePasswordValues } from '@/features/authentication/schemas'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { getSupabase } from '@/services/supabase/client'
import { AuthHeader, FormError } from './AuthHeader'

export function UpdatePasswordPage() {
  useDocumentTitle('Choose a new password')
  const { status, clearRecovery } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null)
    const { error } = await getSupabase().auth.updateUser({ password })
    if (error) return setFormError(describeAuthError(error))
    clearRecovery()
    toast.success('Password updated')
    navigate('/', { replace: true })
  })

  if (status === 'loading') return <SplashScreen />

  if (status === 'signed_out') {
    return (
      <div className="flex flex-1 flex-col px-6">
        <AuthHeader
          title="This link has expired"
          description="Password reset links work once and expire after a while. Request a new one."
        />
        <ButtonLink to="/forgot-password" size="lg" fullWidth>
          Send a new link
        </ButtonLink>
      </div>
    )
  }

  return (
    <div className="flex flex-1 flex-col px-6">
      <AuthHeader title="Choose a new password" />
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <FormError message={formError} />
        <TextField
          label="New password"
          revealable
          autoComplete="new-password"
          hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
          error={errors.password?.message}
          {...register('password')}
        />
        <TextField
          label="Confirm new password"
          revealable
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        <Button type="submit" size="lg" fullWidth loading={isSubmitting} className="mt-2">
          Update password
        </Button>
      </form>
    </div>
  )
}
