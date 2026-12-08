import { z } from 'zod'

export const MIN_PASSWORD_LENGTH = 8

const email = z.string().trim().min(1, 'Enter your email address').pipe(z.email('Enter a valid email address'))

const newPassword = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `Use at least ${MIN_PASSWORD_LENGTH} characters`)
  .max(72, 'Use 72 characters or fewer')

export const signInSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password'),
})
export type SignInValues = z.infer<typeof signInSchema>

export const createAccountSchema = z
  .object({
    displayName: z.string().trim().max(60, 'Use 60 characters or fewer'),
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: "Passwords don't match",
  })
export type CreateAccountValues = z.infer<typeof createAccountSchema>

export const forgotPasswordSchema = z.object({ email })
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>

export const updatePasswordSchema = z
  .object({ password: newPassword, confirmPassword: z.string() })
  .refine((v) => v.password === v.confirmPassword, {
    path: ['confirmPassword'],
    message: "Passwords don't match",
  })
export type UpdatePasswordValues = z.infer<typeof updatePasswordSchema>
