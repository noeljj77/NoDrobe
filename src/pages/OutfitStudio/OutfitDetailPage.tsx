import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { format, formatDistanceToNowStrict, isToday, parseISO } from 'date-fns'
import { CalendarPlus, Check, Copy, Heart, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { BottomSheet, Button, ButtonLink, EmptyState, IconButton, IconLink, ListGroup, ListRowButton, ListRowLink, PageHeader, Skeleton } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { RatingInput } from '@/components/outfits/Rating'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { LaundryDot } from '@/components/wardrobe/LaundryBadge'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { labelFor, OCCASIONS, STYLES } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { orderSelection, outfitPieces, selectionFromOutfit } from '@/features/outfits/builder'
import { useDeleteOutfit, useItemMap, useMarkOutfitWorn, useOutfit, useOutfitQuickUpdate, useOutfitWear, useSaveOutfit, useUpcomingPlans } from '@/features/outfits/hooks'
import { ROLE_BY_ID } from '@/features/outfits/roles'
import { outfitToFormValues } from '@/features/outfits/schema'
import type { OutfitWithItems } from '@/features/outfits/types'
import { markScreen } from '@/utils/currentScreen'
import { clip } from '@/utils/clip'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useGoBack } from '@/hooks/useGoBack'
import { getColour } from '@/services/colour/palette'

export function OutfitDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const backTo = `/outfits${(location.state as { from?: string } | null)?.from ?? ''}`
  const { data: outfit, isPending, isError } = useOutfit(id)
  const { map, isPending: itemsPending } = useItemMap()
  useDocumentTitle(outfit?.name ?? 'Outfit')

  if (isPending || itemsPending) {
    return (
      <>
        <PageHeader title="" back={backTo} />
        <div className="px-5 lg:px-10">
          <Skeleton className="mx-auto aspect-square max-w-md rounded-[var(--radius-photo)]" />
          <Skeleton className="mt-6 h-8 w-2/3" />
        </div>
      </>
    )
  }
  if (isError || !outfit) {
    return (
      <>
        <PageHeader title="Outfit" back={backTo} />
        <EmptyState
          className="mx-5 mt-2"
          title={isError ? "Couldn't load this outfit" : 'This outfit no longer exists'}
          description={isError ? 'Check your connection and try again.' : 'It may have been deleted.'}
          action={<ButtonLink to="/outfits" variant="secondary">Back to outfits</ButtonLink>}
        />
      </>
    )
  }
  return <OutfitDetail outfit={outfit} items={map} backTo={backTo} />
}

function OutfitDetail({ outfit, items, backTo }: { outfit: OutfitWithItems; items: ReadonlyMap<string, ClothingItem>; backTo: string }) {
  const navigate = useNavigate()
  const goBack = useGoBack(backTo)
  const quick = useOutfitQuickUpdate()
  const markWorn = useMarkOutfitWorn()
  const save = useSaveOutfit()
  const { data: wearDates = [] } = useOutfitWear(outfit.id)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const pieces = outfitPieces(outfit, items)
  const roles = new Map(outfit.outfit_items.map((r) => [r.clothing_item_id, r.item_role]))
  const inLaundry = pieces.filter((p) => p.laundry_status === 'in_laundry')
  const wornToday = wearDates.some((d) => isToday(parseISO(d)))
  const lastWorn = wearDates[0]

  const duplicate = async () => {
    const stillHere = markScreen()
    try {
      const values = outfitToFormValues(outfit)
      const copy = await save.mutateAsync({
        id: null,
        values: { ...values, name: `${clip(outfit.name, 73)} (copy)`, is_favourite: false },
        selection: orderSelection(selectionFromOutfit(outfit.outfit_items)).filter((s) => items.has(s.itemId)),
      })
      toast.success('Outfit duplicated', { action: { label: 'Edit copy', onClick: () => navigate(`/outfits/${copy.id}/edit`) } })
      if (stillHere()) navigate(`/outfits/${copy.id}`)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Couldn't duplicate this outfit")
    }
  }

  return (
    <>
      <PageHeader
        title=""
        back={backTo}
        actions={
          <>
            <IconButton
              label={outfit.is_favourite ? 'Remove from favourites' : 'Add to favourites'}
              aria-pressed={outfit.is_favourite}
              onClick={() => quick.mutate({ id: outfit.id, patch: { is_favourite: !outfit.is_favourite } })}
            >
              <Heart className={outfit.is_favourite ? 'size-5 fill-current' : 'size-5'} strokeWidth={1.5} />
            </IconButton>
            <IconLink to={`/outfits/${outfit.id}/edit`} label="Edit outfit">
              <Pencil className="size-5" strokeWidth={1.5} />
            </IconLink>
          </>
        }
      />

      <div className="px-5 pb-10 lg:grid lg:grid-cols-[minmax(0,28rem)_1fr] lg:gap-12 lg:px-10">
        <div className="lg:sticky lg:top-6 lg:self-start">
          <OutfitCollage pieces={pieces} max={6} label={outfit.name} className="mx-auto aspect-square w-full max-w-md" />
          {outfit.colour_palette.length > 0 && (
            <div className="mt-3 flex justify-center gap-1.5" aria-label={`Colours: ${outfit.colour_palette.map((c) => getColour(c)?.label ?? c).join(', ')}`}>
              {outfit.colour_palette.map((c) => (
                <span key={c} className="size-4 rounded-full border border-black/10 dark:border-white/25" style={{ backgroundColor: getColour(c)?.hex }} title={getColour(c)?.label} />
              ))}
            </div>
          )}
        </div>

        <div>
          <header className="mt-6 lg:mt-0">
            <h1 className="font-display text-[28px] leading-[1.15] tracking-[-0.015em]">{outfit.name}</h1>
            {(outfit.occasion || outfit.style) && (
              <p className="mt-1 text-[15px] text-muted">
                {[...new Set([outfit.occasion && labelFor(OCCASIONS, outfit.occasion), outfit.style && labelFor(STYLES, outfit.style)].filter(Boolean))].join(' · ')}
              </p>
            )}
          </header>

          <section className="mt-6 flex flex-col gap-3" aria-label="Wear">
            <Button
              variant={wornToday ? 'secondary' : 'primary'}
              fullWidth
              loading={markWorn.isPending}
              disabled={wornToday || pieces.length === 0}
              icon={wornToday ? <Check className="size-4" /> : undefined}
              onClick={() => markWorn.mutate({ id: outfit.id, wornOn: toDateKey(new Date()) })}
            >
              {wornToday ? 'Worn today' : 'Wear this today'}
            </Button>
            {inLaundry.length > 0 && !wornToday && (
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <LaundryDot status="in_laundry" />
                {inLaundry.length === 1 ? `${inLaundry[0]!.name} is in the laundry` : `${inLaundry.length} pieces are in the laundry`}
              </p>
            )}
          </section>

          <dl className="mt-6 grid grid-cols-3 divide-x divide-line rounded-[var(--radius-photo)] bg-field py-4 text-center">
            <Stat label="Times worn" value={String(wearDates.length)} />
            <Stat label="Last worn" value={lastWorn ? (isToday(parseISO(lastWorn)) ? 'Today' : formatDistanceToNowStrict(parseISO(lastWorn), { addSuffix: true })) : 'Never'} />
            <Stat label="Pieces" value={String(pieces.length)} />
          </dl>

          <div className="mt-6">
            <RatingInput value={outfit.rating ?? 0} onChange={(v) => quick.mutate({ id: outfit.id, patch: { rating: v || null } })} label="Your rating" />
          </div>

          <section className="mt-8" aria-labelledby="outfit-pieces">
            <h2 id="outfit-pieces" className="mb-2 px-4 text-[15px] font-semibold text-muted">Pieces</h2>
            <ul className="list-card">
              {pieces.map((p) => (
                <li key={p.id}>
                  <Link to={`/wardrobe/${p.id}`} className="flex items-center gap-3 py-2.5 active:opacity-60">
                    <ItemPhoto path={p.thumbnail_path} alt="" className="aspect-[4/5] w-12 shrink-0 rounded-lg" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12px] text-muted">{ROLE_BY_ID.get(roles.get(p.id) ?? 'other')?.short}</span>
                      <span className="block truncate text-[15px]">{p.name}</span>
                    </span>
                    {p.laundry_status !== 'clean' && <LaundryDot status={p.laundry_status} className="mr-2" />}
                  </Link>
                </li>
              ))}
            </ul>
            {pieces.length < outfit.outfit_items.length && (
              <p className="mt-2 text-[13px] text-muted">Some pieces were deleted from your wardrobe.</p>
            )}
          </section>

          {outfit.tags.length > 0 && (
            <div className="mt-6 flex flex-wrap gap-1.5" aria-label="Tags">
              {outfit.tags.map((t) => (
                <span key={t} className="max-w-full rounded-[1.75rem] bg-well px-3 py-1 text-sm">{t}</span>
              ))}
            </div>
          )}
          {outfit.description && (
            <div className="mt-6">
              <h2 className="mb-1.5 text-[15px] font-medium">Notes</h2>
              <p className="text-[15px] leading-relaxed whitespace-pre-line">{outfit.description}</p>
            </div>
          )}
          <p className="mt-6 text-[13px] text-muted">Created {format(parseISO(outfit.created_at), 'd MMM yyyy')}</p>

          <div className="mt-8">
            <ListGroup>
              <ListRowLink to={`/calendar/plan?outfit=${outfit.id}`} icon={<CalendarPlus />} label="Plan this outfit" />
              <ListRowButton icon={<Copy />} label={save.isPending ? 'Duplicating…' : 'Duplicate outfit'} onClick={() => !save.isPending && void duplicate()} />
            </ListGroup>
            <ListGroup>
              <ListRowButton label="Delete outfit" className="text-danger" onClick={() => setConfirmDelete(true)} />
            </ListGroup>
          </div>
        </div>
      </div>

      <DeleteOutfitSheet
        outfit={outfit}
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onDeleted={() => {
          toast.success(`${outfit.name} deleted`)
          goBack()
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

function DeleteOutfitSheet({ outfit, open, onClose, onDeleted }: { outfit: OutfitWithItems; open: boolean; onClose: () => void; onDeleted: () => void }) {
  const { data: plans = 0 } = useUpcomingPlans(outfit.id, open)
  const del = useDeleteOutfit()
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={`Delete ${outfit.name}?`}
      footer={
        <div className="flex gap-3">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={del.isPending}>
            Keep it
          </Button>
          <Button
            className="flex-1 bg-danger-fill! text-white!"
            loading={del.isPending}
            onClick={() =>
              del.mutate(outfit.id, {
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
      <div className="space-y-3 pb-2 text-[15px] leading-relaxed">
        <p>The outfit is removed. Your clothes stay in your wardrobe.</p>
        {plans > 0 && (
          <p className="rounded-xl bg-well px-4 py-3 text-[14px]">
            It's planned on {plans === 1 ? '1 upcoming day' : `${plans} upcoming days`}. Those calendar entries stay, without an outfit.
          </p>
        )}
        <p className="text-[14px] text-muted">Past wear history stays in your statistics.</p>
      </div>
    </BottomSheet>
  )
}
