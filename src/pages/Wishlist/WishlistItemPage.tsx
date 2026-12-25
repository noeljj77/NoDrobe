import { useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { useNavigate, useParams } from 'react-router'
import { format, parseISO } from 'date-fns'
import { ExternalLink, Pencil, Shirt, ShoppingBag, Undo2 } from 'lucide-react'
import { BottomSheet, Button, ButtonLink, EmptyState, IconLink, ListGroup, ListRowButton, PageHeader, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { formatPrice } from '@/constants/currency'
import { useCategories } from '@/features/clothing/hooks'
import { useDeleteWishlistItem, useSetPurchased, useWishlistItem } from '@/features/wishlist/hooks'
import type { WishlistItem } from '@/features/wishlist/types'
import { PRIORITIES, shopName } from '@/features/wishlist/wishlist'
import { getColour } from '@/services/colour/palette'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'

export function WishlistItemPage() {
  const { id = '' } = useParams()
  const { data: entry, isPending, isError } = useWishlistItem(id)
  useDocumentTitle(entry?.name ?? 'Wishlist')

  if (isPending) {
    return (
      <>
        <PageHeader title="" back="/wishlist" />
        <div className="px-5 lg:px-10">
          <Skeleton className="mx-auto aspect-[4/5] max-w-md rounded-[var(--radius-photo)]" />
          <Skeleton className="mt-6 h-8 w-2/3" />
        </div>
      </>
    )
  }
  if (isError || !entry) {
    return (
      <>
        <PageHeader title="Wishlist" back="/wishlist" />
        <EmptyState
          className="mx-5 mt-2"
          title={isError ? "Couldn't load this wishlist item" : 'This wishlist item no longer exists'}
          description={isError ? 'Check your connection and try again.' : 'It may have been deleted.'}
          action={<ButtonLink to="/wishlist" variant="secondary">Back to wishlist</ButtonLink>}
        />
      </>
    )
  }
  return <WishlistDetail entry={entry} />
}

function WishlistDetail({ entry }: { entry: WishlistItem }) {
  const navigate = useNavigate()
  const { index: categories } = useCategories()
  const setPurchased = useSetPurchased()
  const del = useDeleteWishlistItem()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const bought = entry.purchase_status === 'purchased'
  const category = entry.category_id ? categories.byId.get(entry.category_id) : undefined
  const parent = category?.parent_id ? categories.byId.get(category.parent_id) : undefined
  const shop = shopName(entry.product_url)
  const colour = entry.colour ? getColour(entry.colour) : undefined
  const back = bought ? '/wishlist?show=bought' : '/wishlist'
  const goBack = useGoBack(back)

  return (
    <>
      <PageHeader
        title=""
        back={back}
        actions={
          <IconLink to={`/wishlist/${entry.id}/edit`} label="Edit wishlist item">
            <Pencil className="size-5" strokeWidth={1.5} />
          </IconLink>
        }
      />

      <div className="px-5 pb-10 lg:grid lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-12 lg:px-10">
        <ItemPhoto path={entry.image_path} fallbackPath={entry.thumbnail_path} alt={entry.name} priority className="mx-auto aspect-[4/5] w-full max-w-md rounded-[var(--radius-photo)]" />

        <div>
          <header className="mt-6 lg:mt-0">
            <h1 className="font-display text-[28px] leading-[1.15] tracking-[-0.015em]">{entry.name}</h1>
            <p className="mt-1 text-[15px] text-muted">
              {bought ? `Bought${entry.purchased_at ? ` ${format(parseISO(entry.purchased_at), 'd MMM yyyy')}` : ''}` : `${PRIORITIES.find((p) => p.value === entry.priority)?.label} priority`}
            </p>
            {(entry.estimated_price !== null || entry.brand) && (
              <p className="mt-1 text-[15px] text-muted">
                {[entry.estimated_price !== null ? `About ${formatPrice(entry.estimated_price)}` : null, entry.brand].filter(Boolean).join(' · ')}
              </p>
            )}
          </header>

          <section className="mt-6 flex flex-col gap-3" aria-label="Actions">
            {!bought && (
              <Button
                fullWidth
                icon={<ShoppingBag className="size-4" />}
                loading={setPurchased.isPending}
                onClick={() =>
                  setPurchased.mutate(
                    { entry, purchased: true },
                    {
                      onSuccess: () =>
                        toast.success(`${entry.name} marked as bought`, {
                          action: { label: 'Add to wardrobe', onClick: () => navigate(`/wardrobe/new?fromWishlist=${entry.id}`) },
                        }),
                    },
                  )
                }
              >
                Mark as bought
              </Button>
            )}
            {bought && !entry.converted_item_id && (
              <>
                <ButtonLink to={`/wardrobe/new?fromWishlist=${entry.id}`} fullWidth icon={<Shirt className="size-4" />}>
                  Add to my wardrobe
                </ButtonLink>
                <p className="text-center text-[13px] text-muted">Opens the wardrobe form filled in from this entry.</p>
              </>
            )}
            {entry.converted_item_id && (
              <ButtonLink to={`/wardrobe/${entry.converted_item_id}`} fullWidth variant="secondary" icon={<Shirt className="size-4" />}>
                View in wardrobe
              </ButtonLink>
            )}
            {entry.product_url && (
              <a
                href={entry.product_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center justify-center gap-2 rounded-full bg-fill text-[15px] font-semibold text-tint active:opacity-60"
              >
                <ExternalLink className="size-4" aria-hidden />
                Open {shop ?? 'shop page'}
              </a>
            )}
          </section>

          <section className="mt-8">
            <h2 className="mb-2 px-4 text-[15px] font-semibold text-muted">Details</h2>
            <dl className="list-card">
              {category && <Row label="Category">{parent ? `${parent.name} · ${category.name}` : category.name}</Row>}
              {colour && (
                <Row label="Colour">
                  <span className="inline-flex items-center gap-2">
                    <span className="size-3.5 rounded-full border border-black/10 dark:border-white/25" style={{ backgroundColor: colour.hex }} aria-hidden />
                    {colour.label}
                  </span>
                </Row>
              )}
              {shop && <Row label="Shop">{shop}</Row>}
              <Row label="Added">{format(parseISO(entry.created_at), 'd MMM yyyy')}</Row>
            </dl>
            {entry.notes && (
              <div className="mt-6">
                <h2 className="mb-2 px-4 text-[15px] font-semibold text-muted">Notes</h2>
                <p className="rounded-[20px] bg-field p-4 text-[17px] leading-relaxed whitespace-pre-line">{entry.notes}</p>
              </div>
            )}
          </section>

          {bought && (
            <Button
              variant="secondary"
              fullWidth
              className="mt-8"
              icon={<Undo2 className="size-4" />}
              loading={setPurchased.isPending}
              onClick={() => setPurchased.mutate({ entry, purchased: false })}
            >
              Not bought after all
            </Button>
          )}
          <div className="mt-8">
            <ListGroup>
              <ListRowButton label="Remove from wishlist" className="text-danger" onClick={() => setConfirmDelete(true)} />
            </ListGroup>
          </div>
        </div>
      </div>

      <BottomSheet
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Remove ${entry.name}?`}
        footer={
          <div className="flex gap-3">
            <Button variant="secondary" className="flex-1" onClick={() => setConfirmDelete(false)} disabled={del.isPending}>
              Keep it
            </Button>
            <Button
              className="flex-1 bg-danger-fill! text-white!"
              loading={del.isPending}
              onClick={() => del.mutate(entry, { onSuccess: goBack })}
            >
              Remove
            </Button>
          </div>
        }
      >
        <p className="pb-2 text-[15px] leading-relaxed">
          The entry and its photo are deleted. This can't be undone.
          {entry.converted_item_id ? ' The piece stays in your wardrobe.' : ''}
        </p>
      </BottomSheet>
    </>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3">
      <dt className="shrink-0 text-[17px]">{label}</dt>
      <dd className="min-w-0 text-right text-[17px] text-muted">{children}</dd>
    </div>
  )
}
