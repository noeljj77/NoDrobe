import { useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { format, formatDistanceToNowStrict, isToday, parseISO } from 'date-fns'
import { Check, Heart, Layers, Pencil, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { BottomSheet, Button, ButtonLink, EmptyState, IconButton, IconLink, PageHeader, SegmentedControl, Skeleton } from '@/components/common'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { formatPrice } from '@/constants/currency'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useCategories, useClothingItem, useDeleteItem, useItemUsage, useLogWear, useQuickUpdate } from '@/features/clothing/hooks'
import { LAUNDRY_STATUSES, OCCASIONS, PATTERNS, SEASONS, STYLES, labelFor, type Option } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { getColour } from '@/services/colour/palette'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function ItemDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const backTo = `/wardrobe${(location.state as { from?: string } | null)?.from ?? ''}`
  const { data: item, isPending, isError } = useClothingItem(id)
  useDocumentTitle(item?.name ?? 'Item')

  if (isPending) {
    return (
      <>
        <PageHeader title="" back={backTo} />
        <div className="px-5 lg:px-10">
          <Skeleton className="mx-auto aspect-[4/5] max-w-md rounded-[var(--radius-photo)]" />
          <Skeleton className="mt-6 h-8 w-2/3" />
        </div>
      </>
    )
  }
  if (isError || !item) {
    return (
      <>
        <PageHeader title="Item" back={backTo} />
        <EmptyState
          className="mx-5 mt-2"
          title={isError ? "Couldn't load this item" : 'This item no longer exists'}
          description={isError ? 'Check your connection and try again.' : 'It may have been deleted.'}
          action={<ButtonLink to="/wardrobe" variant="secondary">Back to wardrobe</ButtonLink>}
        />
      </>
    )
  }
  return <ItemDetail item={item} backTo={backTo} />
}

function ItemDetail({ item, backTo }: { item: ClothingItem; backTo: string }) {
  const navigate = useNavigate()
  const { index: categories } = useCategories()
  const quick = useQuickUpdate()
  const logWear = useLogWear()
  const [confirmDelete, setConfirmDelete] = useState(false)

  const category = categories.byId.get(item.category_id)
  const sub = item.subcategory_id ? categories.byId.get(item.subcategory_id) : undefined
  const wornToday = item.last_worn_on ? isToday(parseISO(item.last_worn_on)) : false
  const costPerWear = item.purchase_price !== null && item.wear_count > 0 ? item.purchase_price / item.wear_count : null

  return (
    <>
      <PageHeader
        title=""
        back={backTo}
        actions={
          <>
            <IconButton
              label={item.is_favourite ? 'Remove from favourites' : 'Add to favourites'}
              aria-pressed={item.is_favourite}
              onClick={() => quick.mutate({ id: item.id, patch: { is_favourite: !item.is_favourite } })}
            >
              <Heart className={item.is_favourite ? 'size-5 fill-current' : 'size-5'} strokeWidth={1.5} />
            </IconButton>
            <IconLink to={`/wardrobe/${item.id}/edit`} label="Edit item">
              <Pencil className="size-5" strokeWidth={1.5} />
            </IconLink>
          </>
        }
      />

      <div className="px-5 pb-10 lg:grid lg:grid-cols-[minmax(0,26rem)_1fr] lg:gap-12 lg:px-10">
        <ItemPhoto path={item.image_path} fallbackPath={item.thumbnail_path} alt={item.name} priority className="mx-auto aspect-[4/5] w-full max-w-md rounded-[var(--radius-photo)]" />

        <div>
          <header className="mt-6 lg:mt-0">
            <p className="text-[13px] tracking-[0.08em] text-muted uppercase">
              {[category?.name, sub?.name].filter(Boolean).join(' · ')}
            </p>
            <h1 className="mt-1.5 font-display text-[2rem] leading-[1.1] tracking-[-0.02em] text-ink">{item.name}</h1>
            {item.brand && <p className="mt-1 text-[15px] text-muted">{item.brand}</p>}
          </header>

          <section className="mt-6 flex flex-col gap-3" aria-label="Status">
            <SegmentedControl
              label="Laundry status"
              value={item.laundry_status}
              options={LAUNDRY_STATUSES}
              onChange={(laundry_status) => quick.mutate({ id: item.id, patch: { laundry_status } })}
            />
            <Button
              variant={wornToday ? 'secondary' : 'primary'}
              fullWidth
              loading={logWear.isPending}
              disabled={wornToday}
              icon={wornToday ? <Check className="size-4" /> : undefined}
              onClick={() => logWear.mutate({ id: item.id, wornOn: toDateKey(new Date()), setStatus: 'worn' })}
            >
              {wornToday ? 'Worn today' : 'Wore it today'}
            </Button>
          </section>

          <dl className="mt-6 grid grid-cols-3 divide-x divide-line rounded-[var(--radius-photo)] border border-line bg-surface py-4 text-center">
            <Stat label="Times worn" value={String(item.wear_count)} />
            <Stat
              label="Last worn"
              value={item.last_worn_on ? (isToday(parseISO(item.last_worn_on)) ? 'Today' : formatDistanceToNowStrict(parseISO(item.last_worn_on), { addSuffix: true })) : 'Never'}
            />
            <Stat label="Cost per wear" value={costPerWear !== null ? formatPrice(Math.round(costPerWear)) : '—'} />
          </dl>

          <Details item={item} />
          <Usage itemId={item.id} />

          <ButtonLink to={`/outfits/new?item=${item.id}`} variant="secondary" fullWidth className="mt-8" icon={<Layers className="size-4" />}>
            Create an outfit with this
          </ButtonLink>

          <Button variant="danger" fullWidth className="mt-3" icon={<Trash2 className="size-4" />} onClick={() => setConfirmDelete(true)}>
            Delete item
          </Button>
        </div>
      </div>

      <DeleteSheet
        item={item}
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onDeleted={() => {
          toast.success(`${item.name} deleted`)
          navigate(backTo, { replace: true })
        }}
      />
    </>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-2">
      <dt className="text-[12px] text-muted">{label}</dt>
      <dd className="mt-1 text-[15px] font-medium">{value}</dd>
    </div>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-6 py-3.5">
      <dt className="shrink-0 text-[14px] text-muted">{label}</dt>
      <dd className="text-right text-[14px]">{children}</dd>
    </div>
  )
}

const tags = (options: readonly Option[], values: string[]) => values.map((v) => labelFor(options, v)).join(', ')

function ColourValue({ name }: { name: string }) {
  const c = getColour(name)
  return (
    <span className="inline-flex items-center gap-2">
      <span className="size-3.5 rounded-full border border-black/10" style={{ backgroundColor: c?.hex }} aria-hidden />
      {c?.label ?? name}
    </span>
  )
}

function Details({ item }: { item: ClothingItem }) {
  const rows: [string, ReactNode][] = []
  if (item.primary_colour)
    rows.push([
      'Colour',
      <span className="inline-flex flex-wrap justify-end gap-3">
        <ColourValue name={item.primary_colour} />
        {item.secondary_colour && <ColourValue name={item.secondary_colour} />}
      </span>,
    ])
  if (item.size) rows.push(['Size', item.size])
  if (item.material) rows.push(['Material', item.material])
  if (item.pattern) rows.push(['Pattern', labelFor(PATTERNS, item.pattern)])
  if (item.occasions.length) rows.push(['Occasions', tags(OCCASIONS, item.occasions)])
  if (item.style_tags.length) rows.push(['Style', tags(STYLES, item.style_tags)])
  if (item.seasons.length) rows.push(['Seasons', tags(SEASONS, item.seasons)])
  if (item.purchase_price !== null) rows.push(['Price', formatPrice(item.purchase_price)])
  if (item.purchase_date) rows.push(['Bought', format(parseISO(item.purchase_date), 'd MMM yyyy')])
  rows.push(['Added', format(parseISO(item.created_at), 'd MMM yyyy')])

  return (
    <section className="mt-8">
      <h2 className="mb-1 text-sm font-medium">Details</h2>
      <dl className="divide-y divide-line border-y border-line">
        {rows.map(([label, value]) => (
          <Row key={label} label={label}>
            {value}
          </Row>
        ))}
      </dl>
      {item.description && <Paragraph title="Description" text={item.description} />}
      {item.notes && <Paragraph title="Notes" text={item.notes} />}
    </section>
  )
}

function Paragraph({ title, text }: { title: string; text: string }) {
  return (
    <div className="mt-6">
      <h2 className="mb-1.5 text-sm font-medium">{title}</h2>
      <p className="text-[15px] leading-relaxed whitespace-pre-line text-text">{text}</p>
    </div>
  )
}

function Usage({ itemId }: { itemId: string }) {
  const { data } = useItemUsage(itemId)
  if (!data || data.outfits.length === 0) return null
  return (
    <section className="mt-8">
      <h2 className="mb-2 text-sm font-medium">In {data.outfits.length === 1 ? '1 outfit' : `${data.outfits.length} outfits`}</h2>
      <ul className="flex flex-wrap gap-2">
        {data.outfits.map((o) => (
          <li key={o.id}>
            <Link to={`/outfits/${o.id}`} className="inline-flex h-9 items-center rounded-full border border-line bg-surface px-4 text-sm">
              {o.name}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}

function DeleteSheet({ item, open, onClose, onDeleted }: { item: ClothingItem; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const { data: usage, isPending } = useItemUsage(item.id)
  const del = useDeleteItem()
  const outfits = usage?.outfits.length ?? 0

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Delete ${item.name}?`}
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={del.isPending}>
            Keep it
          </Button>
          <Button
            className="flex-1 bg-danger! text-white!"
            loading={del.isPending}
            disabled={isPending}
            onClick={() =>
              del.mutate(item, {
                onSuccess: () => {
                  onClose()
                  onDeleted()
                },
                onError: (e) => toast.error(e.message),
              })
            }
          >
            Delete
          </Button>
        </div>
      }
    >
      <div className="space-y-3 px-5 pb-2 text-[15px] leading-relaxed text-text">
        <p>The photo and all details are removed permanently. This can't be undone.</p>
        {outfits > 0 && (
          <p className="rounded-xl bg-well px-4 py-3 text-[14px]">
            It's used in {outfits === 1 ? '1 outfit' : `${outfits} outfits`} ({usage!.outfits.map((o) => o.name).join(', ')}). It will be
            removed from {outfits === 1 ? 'that outfit' : 'those outfits'}
            {usage!.plannedDates > 0 ? `, which ${usage!.plannedDates === 1 ? 'is' : 'are'} planned on ${usage!.plannedDates} upcoming ${usage!.plannedDates === 1 ? 'day' : 'days'}` : ''}.
          </p>
        )}
        <p className="text-[14px] text-muted">Past wear history stays in your statistics.</p>
      </div>
    </BottomSheet>
  )
}
