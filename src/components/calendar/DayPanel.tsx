import { useState } from 'react'
import { Link } from 'react-router'
import { format, parseISO } from 'date-fns'
import { Plus, Shirt, X } from 'lucide-react'
import { BottomSheet, Button, ButtonLink } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import type { ClothingItem } from '@/features/clothing/types'
import { useDeletePlan, useRemoveWear } from '@/features/calendar/hooks'
import { dayPhrase, formatDayLabel, type DayInfo, planTitle } from '@/features/calendar/plans'
import type { Plan } from '@/features/calendar/types'
import { outfitPieces } from '@/features/outfits/builder'
import { useMarkOutfitWorn } from '@/features/outfits/hooks'
import type { OutfitWithItems } from '@/features/outfits/types'
import { OutfitPickerSheet } from './OutfitPickerSheet'
import { PlanCard } from './PlanCard'

interface Props {
  dateKey: string
  today: string
  info: DayInfo
  outfits: ReadonlyMap<string, OutfitWithItems>
  items: ReadonlyMap<string, ClothingItem>
}

type Removal = { kind: 'plan'; plan: Plan } | { kind: 'wear'; label: string; itemIds: string[] }

/** Everything about one day: plans, what was worn, and what you can do. */
export function DayPanel({ dateKey, today, info, outfits, items }: Props) {
  const [picker, setPicker] = useState(false)
  const [removal, setRemoval] = useState<Removal | null>(null)
  const wear = useMarkOutfitWorn()
  const deletePlan = useDeletePlan()
  const removeWear = useRemoveWear()
  const isPast = dateKey < today
  const canLog = dateKey <= today

  // What was worn: outfits first, then pieces worn on their own.
  const wornOutfits = info.wornOutfitIds.map((id) => outfits.get(id)).filter((o): o is OutfitWithItems => !!o)
  const inWornOutfit = new Set(wornOutfits.flatMap((o) => o.outfit_items.map((i) => i.clothing_item_id)))
  const loosePieces = info.wornItemIds.filter((id) => !inWornOutfit.has(id)).map((id) => items.get(id)).filter((i): i is ClothingItem => !!i)
  const label = formatDayLabel(dateKey, today)
  const relative = ['Today', 'Tomorrow', 'Yesterday'].includes(label)
  const phrase = dayPhrase(dateKey, today)
  const nothing = info.plans.length === 0 && info.wornItemIds.length === 0

  return (
    <section aria-label={format(parseISO(dateKey), 'EEEE d MMMM')} className="mt-6 pb-6">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-display text-[22px] leading-tight tracking-[-0.01em]">
          {label}
          {relative && (
            <span className="ml-2 text-[15px] font-normal tracking-normal text-muted">{format(parseISO(dateKey), 'EEE d MMM')}</span>
          )}
        </h2>
      </div>

      {nothing && <p className="mb-4 text-[15px] text-muted">{isPast ? 'Nothing planned or logged.' : 'Nothing planned yet.'}</p>}

      {info.plans.length > 0 && (
        <ul className="mb-5 space-y-3" aria-label="Plans">
          {info.plans.map((p) => {
            const outfit = p.outfit_id ? outfits.get(p.outfit_id) : undefined
            return (
              <li key={p.id}>
                <PlanCard
                  plan={p}
                  outfit={outfit}
                  items={items}
                  today={today}
                  worn={!!p.outfit_id && info.wornOutfitIds.includes(p.outfit_id)}
                  wearing={wear.isPending}
                  onWear={() => outfit && wear.mutate({ id: outfit.id, wornOn: dateKey })}
                  onRemove={() => setRemoval({ kind: 'plan', plan: p })}
                />
              </li>
            )
          })}
        </ul>
      )}

      {info.wornItemIds.length > 0 && (
        <div className="mb-5">
          <h3 className="mb-2 px-4 text-[15px] font-semibold text-muted">{dateKey === today ? 'Worn today' : 'Worn'}</h3>
          <ul className="list-card">
            {wornOutfits.map((o) => {
              const ids = o.outfit_items.map((i) => i.clothing_item_id).filter((id) => info.wornItemIds.includes(id))
              return (
                <li key={o.id} className="flex items-center gap-3 py-2">
                  <Link to={`/outfits/${o.id}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-80">
                    <OutfitCollage pieces={outfitPieces(o, items)} label="" className="size-11 shrink-0 rounded-lg" />
                    <span className="truncate text-[15px]">{o.name}</span>
                  </Link>
                  <RemoveButton label={`Remove ${o.name} from this day`} onClick={() => setRemoval({ kind: 'wear', label: o.name, itemIds: ids })} />
                </li>
              )
            })}
            {loosePieces.map((i) => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <Link to={`/wardrobe/${i.id}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-80">
                  <ItemPhoto path={i.thumbnail_path} alt="" className="aspect-[4/5] w-11 shrink-0 rounded-lg" />
                  <span className="truncate text-[15px]">{i.name}</span>
                </Link>
                <RemoveButton label={`Remove ${i.name} from this day`} onClick={() => setRemoval({ kind: 'wear', label: i.name, itemIds: [i.id] })} />
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="flex flex-col gap-2">
        {!isPast && (
          <ButtonLink to={`/calendar/plan?date=${dateKey}`} variant={info.plans.length ? 'secondary' : 'primary'} fullWidth icon={<Plus className="size-4" />}>
            {info.plans.length ? 'Plan another outfit' : 'Plan an outfit'}
          </ButtonLink>
        )}
        {canLog && outfits.size > 0 && (
          <Button variant={isPast ? 'secondary' : 'ghost'} fullWidth icon={<Shirt className="size-4" />} onClick={() => setPicker(true)}>
            Log an outfit worn {dateKey === today ? 'today' : 'this day'}
          </Button>
        )}
      </div>

      <OutfitPickerSheet
        open={picker}
        onClose={() => setPicker(false)}
        title={`Worn ${phrase}`}
        outfits={[...outfits.values()]}
        items={items}
        onPick={(o) => {
          setPicker(false)
          wear.mutate({ id: o.id, wornOn: dateKey })
        }}
      />

      <BottomSheet
        open={!!removal}
        onClose={() => setRemoval(null)}
        title={removal?.kind === 'plan' ? 'Remove this plan?' : 'Remove from wear history?'}
        footer={
          <div className="grid grid-cols-2 gap-2">
            <Button variant="secondary" onClick={() => setRemoval(null)}>
              Keep
            </Button>
            <Button
              variant="danger"
              loading={deletePlan.isPending || removeWear.isPending}
              onClick={() => {
                if (!removal) return
                const done = { onSuccess: () => setRemoval(null) }
                if (removal.kind === 'plan') deletePlan.mutate(removal.plan.id, done)
                else removeWear.mutate({ itemIds: removal.itemIds, wornOn: dateKey }, done)
              }}
            >
              Remove
            </Button>
          </div>
        }
      >
        <p className="text-[15px]">
          {removal?.kind === 'plan'
            ? `${planTitle(removal.plan, removal.plan.outfit_id ? outfits.get(removal.plan.outfit_id) : undefined)} will no longer be planned ${phrase}. The outfit itself stays saved.`
            : `${removal?.label} will no longer count as worn ${phrase}. Wear counts and last-worn dates are updated.`}
        </p>
      </BottomSheet>
    </section>
  )
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-full text-muted active:opacity-50">
      <X className="size-4" aria-hidden />
    </button>
  )
}
