import { type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { Check, ChevronRight, RefreshCw, Sparkles } from 'lucide-react'
import { Button, ButtonLink, SectionHeader, Skeleton } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { LaundryDot } from '@/components/wardrobe/LaundryBadge'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useUpcomingPlanList } from '@/features/calendar/hooks'
import { planMeta } from '@/features/calendar/plans'
import type { Plan } from '@/features/calendar/types'
import { labelFor, OCCASIONS } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { useMarkItemsWorn } from '@/features/discover/hooks'
import { openInDiscover } from '@/features/discover/session'
import { useTodaysOutfit } from '@/features/discover/useTodaysOutfit'
import { outfitPieces } from '@/features/outfits/builder'
import { useItemMap, useMarkOutfitWorn, useOutfits } from '@/features/outfits/hooks'
import type { OutfitWithItems } from '@/features/outfits/types'

/** Home's answer to "what am I wearing today": the outfit planned for today, or else the day's suggestion. */
export function TodayCard() {
  const today = toDateKey(new Date())
  const plans = useUpcomingPlanList(today)
  const outfits = useOutfits()
  const planned = (plans.data ?? [])
    .filter((plan) => plan.scheduled_date === today)
    .map((plan) => ({ plan, outfit: outfits.data?.find((o) => o.id === plan.outfit_id) }))
    .find((p): p is { plan: Plan; outfit: OutfitWithItems } => !!p.outfit)
  // Wait for the plans (unless offline without them), so a suggestion never flashes up and changes.
  const waiting = (plans.isPending && plans.fetchStatus !== 'paused') || (outfits.isPending && outfits.fetchStatus !== 'paused')

  return (
    <section className="mb-8" aria-label="Today's outfit">
      <SectionHeader title="Today's outfit" action={{ label: 'More ideas', to: '/discover' }} />
      {waiting ? <Skeleton className="h-52 rounded-[20px]" /> : planned ? <Planned {...planned} today={today} /> : <Suggested today={today} />}
    </section>
  )
}

function Planned({ plan, outfit, today }: { plan: Plan; outfit: OutfitWithItems; today: string }) {
  const { map: items } = useItemMap()
  const wear = useMarkOutfitWorn()
  const pieces = outfitPieces(outfit, items)
  return (
    <Card pieces={pieces} today={today} label={outfit.name} title={outfit.name} detail={['Planned', planMeta(plan, outfit.name, plan.occasion ? labelFor(OCCASIONS, plan.occasion) : null)].filter(Boolean).join(' · ')} to={`/outfits/${outfit.id}`}>
      <WearButton pieces={pieces} today={today} busy={wear.isPending} onWear={() => wear.mutate({ id: outfit.id, wornOn: today })} />
      <ButtonLink to={`/calendar/plans/${plan.id}/edit`} variant="secondary">
        Change
      </ButtonLink>
    </Card>
  )
}

function Suggested({ today }: { today: string }) {
  const navigate = useNavigate()
  const { rec, message, isPending, another } = useTodaysOutfit()
  const wear = useMarkItemsWorn()

  if (isPending) return <Skeleton className="h-52 rounded-[20px]" />
  if (!rec) {
    return (
      <Link to="/discover" className="flex items-center gap-3 rounded-[20px] bg-field p-5 active:opacity-70">
        <Sparkles className="size-5 shrink-0 text-tint" strokeWidth={1.75} aria-hidden />
        <span className="text-[15px] text-muted">{message ?? 'Add a few more pieces for daily suggestions.'}</span>
      </Link>
    )
  }
  const pieces = rec.pieces.map((p) => p.item)
  return (
    <Card
      pieces={pieces}
      today={today}
      label={rec.title}
      title={rec.pieces.filter((p) => p.role !== 'accessory').map((p) => p.item.name).join(' + ')}
      detail={rec.reasons[0] ?? rec.summary}
      onOpen={() => {
        openInDiscover(rec)
        navigate('/discover')
      }}
    >
      <WearButton pieces={pieces} today={today} busy={wear.isPending} onWear={() => wear.mutate({ itemIds: pieces.map((p) => p.id), wornOn: today })} />
      <Button variant="secondary" onClick={another} icon={<RefreshCw className="size-4" aria-hidden />}>
        Another
      </Button>
    </Card>
  )
}

interface CardProps {
  pieces: ClothingItem[]
  today: string
  label: string
  title: string
  detail: string
  to?: string
  onOpen?: () => void
  children: ReactNode
}

const wornOn = (pieces: readonly ClothingItem[], day: string) => pieces.length > 0 && pieces.every((p) => p.last_worn_on === day)

function Card({ pieces, today, label, title, detail, to, onOpen, children }: CardProps) {
  // Only a warning while it's still to be worn.
  const washing = wornOn(pieces, today) ? [] : pieces.filter((p) => p.laundry_status === 'in_laundry')
  const open = 'flex w-full items-center gap-4 text-left active:opacity-70'
  const body = (
    <>
      <OutfitCollage pieces={pieces} label={label} className="size-28 shrink-0 rounded-[14px]" />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-3 text-[17px] leading-snug font-semibold">{title}</span>
        <span className="mt-1 line-clamp-2 text-[14px] leading-snug text-muted">{detail}</span>
        {washing.length > 0 && (
          <span className="mt-1.5 flex items-center gap-1.5 text-[13px] text-muted">
            <LaundryDot status="in_laundry" className="shrink-0" />
            <span className="truncate">{washing.length === 1 ? `${washing[0]!.name} is in the laundry` : `${washing.length} pieces in the laundry`}</span>
          </span>
        )}
      </span>
      <ChevronRight className="size-[18px] shrink-0 text-muted/70" strokeWidth={2} aria-hidden />
    </>
  )
  return (
    <div className="rounded-[20px] bg-field p-3">
      {to ? (
        <Link to={to} className={open}>
          {body}
        </Link>
      ) : (
        <button type="button" onClick={onOpen} className={open}>
          {body}
        </button>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">{children}</div>
    </div>
  )
}

function WearButton({ pieces, today, busy, onWear }: { pieces: ClothingItem[]; today: string; busy: boolean; onWear: () => void }) {
  const worn = wornOn(pieces, today)
  return (
    <Button onClick={onWear} loading={busy} disabled={worn || pieces.length === 0} variant={worn ? 'secondary' : 'primary'} icon={worn ? <Check className="size-4" aria-hidden /> : undefined}>
      {worn ? 'Worn today' : 'Wear today'}
    </Button>
  )
}
