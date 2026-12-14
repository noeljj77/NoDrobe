import { Link } from 'react-router'
import { Check, Shirt } from 'lucide-react'
import { Button } from '@/components/common'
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

const action = 'flex h-10 items-center justify-center rounded-full bg-fill px-1 text-[15px] font-medium whitespace-nowrap text-tint active:opacity-60'

/** One planned outfit: what, when, why, and what you can do with it. */
export function PlanCard({ plan, outfit, items, today, showDate, worn, wearing, onWear, onRemove }: Props) {
  const title = planTitle(plan, outfit)
  const meta = planMeta(plan, outfit?.name, plan.occasion ? labelFor(OCCASIONS, plan.occasion) : null, showDate ? formatDayLabel(plan.scheduled_date, today) : undefined)
  const actions = !!(onWear || onRemove)

  return (
    <article className="rounded-[20px] bg-field p-3" aria-label={`${title}${showDate ? `, ${formatDayLabel(plan.scheduled_date, today)}` : ''}`}>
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
        <div className="mt-3 space-y-2">
          {onWear && !worn && canWearPlan(plan, today) && outfit && (
            <Button fullWidth onClick={onWear} loading={wearing} icon={<Shirt className="size-4" aria-hidden />}>
              {plan.scheduled_date === today ? 'Wear today' : 'Log as worn'}
            </Button>
          )}
          <div className="grid auto-cols-fr grid-flow-col gap-2">
            <Link to={`/calendar/plans/${plan.id}/edit`} className={action}>
              Edit
            </Link>
            {outfit && (
              <Link to={`/calendar/plan?outfit=${outfit.id}`} className={action}>
                Plan again
              </Link>
            )}
            {onRemove && (
              <button type="button" onClick={onRemove} className={action} aria-label={`Remove plan: ${title}`}>
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </article>
  )
}
