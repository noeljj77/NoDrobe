import type { ReactNode } from 'react'

/** The one loud moment on signed-out screens: the wordmark at display size. */
export function AuthHeader({ title, description }: { title?: string; description?: ReactNode }) {
  return (
    <header className="pt-[12vh] pb-10">
      <p className="font-display text-[3.75rem] leading-[0.95] tracking-[-0.035em]">NoDrobe</p>
      {title ? (
        <h1 className="mt-6 text-xl font-medium">{title}</h1>
      ) : (
        <h1 className="mt-3 text-[15px] text-muted">Your wardrobe, figured out.</h1>
      )}
      {description && <p className="mt-2 text-[15px] leading-relaxed text-muted">{description}</p>}
    </header>
  )
}

export function FormError({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <p role="alert" className="rounded-xl border border-danger/25 bg-danger/5 px-4 py-3 text-[14px] text-danger">
      {message}
    </p>
  )
}
