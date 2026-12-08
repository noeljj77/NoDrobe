import { Heart } from 'lucide-react'
import { EmptyState, PageHeader } from '@/components/common'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function WishlistPage() {
  useDocumentTitle('Wishlist')
  return (
    <>
      <PageHeader title="Wishlist" back="/" />
      <div className="px-5 lg:px-10">
        <EmptyState
          icon={<Heart />}
          title="Nothing on your wishlist"
          description="Save clothes you want to buy with a photo, price and link. When you buy one, move it straight into your wardrobe."
        />
      </div>
    </>
  )
}
