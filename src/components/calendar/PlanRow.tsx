import { Link } from 'react-router'
import { ChevronRight, Shirt } from 'lucide-react'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { labelFor, OCCASIONS } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { formatDayLabel, planTitle, planMeta } from '@/features/calendar/plans'
import type { Plan } from '@/features/calendar/types'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'

/** Compact plan row (lists, Home): opens the day in the calendar. */
export function PlanRow({ plan, outfit, items, today }: { plan: Plan; outfit: OutfitWithItems | undefined; items: ReadonlyMap<string, ClothingItem>; today: string }) {
  const meta = planMeta(plan, !!outfit, plan.occasion ? labelFor(OCCASIONS, plan.occasion) : null)
  return (
    <Link to={`/calendar?date=${plan.scheduled_date}`} className="flex items-center gap-3 py-2.5 active:bg-well">
      {outfit ? (
        <OutfitCollage pieces={outfitPieces(outfit, items)} label="" className="size-14 shrink-0 rounded-xl" />
      ) : (
        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-well text-muted">
          <Shirt className="size-5" strokeWidth={1.25} aria-hidden />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-[12px] tracking-[0.06em] text-muted uppercase">{formatDayLabel(plan.scheduled_date, today)}</span>
        <span className="block truncate text-[15px]">{planTitle(plan, outfit)}</span>
        {meta && <span className="block truncate text-[13px] text-muted">{meta}</span>}
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden />
    </Link>
  )
}
