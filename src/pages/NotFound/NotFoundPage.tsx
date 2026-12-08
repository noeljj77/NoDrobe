import { ButtonLink } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function NotFoundPage() {
  useDocumentTitle('Page not found')
  return (
    <div className="px-5 pt-20 lg:px-10">
      <h1 className="font-display text-4xl leading-tight">This page isn't in your wardrobe.</h1>
      <p className="mt-3 text-muted">The link may be old, or the item may have been deleted.</p>
      <ButtonLink to="/" className="mt-8">
        Go to Home
      </ButtonLink>
    </div>
  )
}
