import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router'
import { Heart, Plus } from 'lucide-react'
import { ButtonLink, EmptyState, IconLink, PageHeader, SegmentedControl, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { formatPrice } from '@/constants/currency'
import { useWishlist } from '@/features/wishlist/hooks'
import type { WishlistItem } from '@/features/wishlist/types'
import { shopName, sortWishlist, summariseWishlist } from '@/features/wishlist/wishlist'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const VIEWS = [
  { value: 'wanted', label: 'Wanted' },
  { value: 'purchased', label: 'Bought' },
] as const

export function WishlistPage() {
  useDocumentTitle('Wishlist')
  const [params, setParams] = useSearchParams()
  const view = params.get('show') === 'bought' ? 'purchased' : 'wanted'
  const { data: entries, isPending, error } = useWishlist()

  const sorted = useMemo(() => sortWishlist(entries ?? []), [entries])
  const summary = useMemo(() => summariseWishlist(entries ?? []), [entries])
  const shown = sorted.filter((e) => e.purchase_status === view)

  const add = (
    <IconLink to="/wishlist/new" label="Add to wishlist">
      <Plus className="size-5" strokeWidth={1.5} />
    </IconLink>
  )

  if (isPending) {
    return (
      <>
        <PageHeader title="Wishlist" back="/" actions={add} />
        <div className="grid grid-cols-2 gap-x-3 gap-y-6 px-5 lg:px-10">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-[var(--radius-photo)]" />
          ))}
        </div>
      </>
    )
  }
  if (error) {
    return (
      <>
        <PageHeader title="Wishlist" back="/" />
        <p role="alert" className="px-5 text-[15px] text-muted lg:px-10">{error.message}</p>
      </>
    )
  }
  if (!entries?.length) {
    return (
      <>
        <PageHeader title="Wishlist" back="/" />
        <div className="px-5 lg:px-10">
          <EmptyState
            icon={<Heart />}
            title="Nothing on your wishlist"
            description="Save clothes you want to buy with a photo, price and link. When you buy one, move it straight into your wardrobe."
            action={<ButtonLink to="/wishlist/new" icon={<Plus className="size-4" />}>Add to wishlist</ButtonLink>}
          />
        </div>
      </>
    )
  }

  const subtitle =
    summary.wanted === 0
      ? 'Everything here is bought.'
      : summary.wantedTotal > 0
        ? `${summary.wanted} wanted · about ${formatPrice(summary.wantedTotal)}${summary.unpriced ? ` plus ${summary.unpriced} without a price` : ''}`
        : `${summary.wanted} wanted`

  return (
    <>
      <PageHeader title="Wishlist" back="/" subtitle={subtitle} actions={add} />
      <div className="px-5 pb-10 lg:px-10">
        {summary.purchased > 0 && (
          <div className="mb-5 md:max-w-sm">
            <SegmentedControl
              label="Show"
              value={view}
              options={VIEWS.map((v) => ({ ...v, label: v.value === 'purchased' ? `Bought · ${summary.purchased}` : `Wanted · ${summary.wanted}` }))}
              onChange={(v) => setParams(v === 'purchased' ? { show: 'bought' } : {}, { replace: true })}
            />
          </div>
        )}
        {shown.length === 0 ? (
          <p className="py-10 text-center text-[15px] text-muted">
            {view === 'wanted' ? 'Nothing left to buy. Add something new with +.' : 'Nothing bought yet.'}
          </p>
        ) : (
          <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {shown.map((entry) => (
              <li key={entry.id}>
                <WishlistCard entry={entry} />
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  )
}

function WishlistCard({ entry }: { entry: WishlistItem }) {
  const shop = shopName(entry.product_url)
  const detail = [entry.estimated_price !== null ? formatPrice(entry.estimated_price) : null, entry.brand ?? shop].filter(Boolean).join(' · ')
  return (
    <Link to={`/wishlist/${entry.id}`} className="block active:opacity-80">
      <div className="relative">
        <ItemPhoto path={entry.thumbnail_path} alt={entry.name} className="aspect-[4/5] rounded-[var(--radius-photo)]" />
        {entry.purchase_status === 'wanted' && entry.priority === 'high' && (
          <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-medium tracking-[0.04em] backdrop-blur">
            High priority
          </span>
        )}
        {entry.converted_item_id && (
          <span className="absolute top-2 left-2 rounded-full bg-surface/90 px-2.5 py-1 text-[11px] font-medium backdrop-blur">In wardrobe</span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[14px] leading-snug">{entry.name}</p>
        {detail && <p className="mt-0.5 truncate text-[12.5px] text-muted">{detail}</p>}
      </div>
    </Link>
  )
}
