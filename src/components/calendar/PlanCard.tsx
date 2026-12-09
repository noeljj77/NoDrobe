import { Link } from 'react-router'
import { Check, Pencil, Repeat, Shirt, Trash2 } from 'lucide-react'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { labelFor, OCCASIONS } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { canWearPlan, formatDayLabel, planMeta, planTitle } from '@/features/calendar/plans'
import type { Plan } from '@/features/calendar/types'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'

interface Props {
  plan: Plan
  outfit: OutfitWithItems | undefined
  items: ReadonlyMap<string, ClothingItem>
  today: string
  /** Show the date (lists), or not (inside a day). */
  showDate?: boolean
  worn?: boolean
  wearing?: boolean
  onWear?: () => void
  onRemove?: () => void
}

/** One planned outfit: what, when, why, and what you can do with it. */
export function PlanCard({ plan, outfit, items, today, showDate, worn, wearing, onWear, onRemove }: Props) {
  const title = planTitle(plan, outfit)
  const meta = planMeta(plan, !!outfit, plan.occasion ? labelFor(OCCASIONS, plan.occasion) : null, showDate ? formatDayLabel(plan.scheduled_date, today) : undefined)
  const actions = !!(onWear || onRemove)

  return (
    <article className="rounded-2xl border border-line bg-surface p-3" aria-label={`${title}${showDate ? `, ${formatDayLabel(plan.scheduled_date, today)}` : ''}`}>
      <div className="flex gap-3">
        {outfit ? (
          <Link to={`/outfits/${outfit.id}`} className="shrink-0 active:opacity-80" aria-label={`Open ${outfit.name}`}>
            <OutfitCollage pieces={outfitPieces(outfit, items)} label="" className="size-20 rounded-xl" />
          </Link>
        ) : (
          <div className="flex size-20 shrink-0 items-center justify-center rounded-xl bg-well text-muted">
            <Shirt className="size-6" strokeWidth={1.25} aria-hidden />
          </div>
        )}
        <div className="min-w-0 flex-1 py-0.5">
          <h3 className="truncate text-[15px] font-medium">{title}</h3>
          {meta && <p className="mt-0.5 truncate text-[13px] text-muted">{meta}</p>}
          {plan.notes && <p className="mt-1 line-clamp-2 text-[13px]">{plan.notes}</p>}
          {worn && (
            <p className="mt-1 flex items-center gap-1 text-[13px]">
              <Check className="size-3.5" aria-hidden /> Worn
            </p>
          )}
        </div>
      </div>
      {actions && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-line pt-3">
          {onWear && !worn && canWearPlan(plan, today) && outfit && (
            <button type="button" onClick={onWear} disabled={wearing} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-ink px-3.5 text-[13px] text-on-ink disabled:opacity-60">
              <Shirt className="size-3.5" aria-hidden />
              {plan.scheduled_date === today ? 'Wear today' : 'Log as worn'}
            </button>
          )}
          <Link to={`/calendar/plans/${plan.id}/edit`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] active:bg-well">
            <Pencil className="size-3.5" aria-hidden /> Edit
          </Link>
          {outfit && (
            <Link to={`/calendar/plan?outfit=${outfit.id}`} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] active:bg-well">
              <Repeat className="size-3.5" aria-hidden /> Plan again
            </Link>
          )}
          {onRemove && (
            <button type="button" onClick={onRemove} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-[13px] active:bg-well" aria-label={`Remove plan: ${title}`}>
              <Trash2 className="size-3.5" aria-hidden /> Remove
            </button>
          )}
        </div>
      )}
    </article>
  )
}
