import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { addDays, format, parseISO } from 'date-fns'
import { Check, Luggage, RefreshCw } from 'lucide-react'
import { Button, Chip, ChipRow, EmptyState, PageHeader, Skeleton, TextField } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { useAuth } from '@/app/providers/AuthProvider'
import { OCCASIONS } from '@/features/clothing/options'
import { useDiscoverData } from '@/features/discover/hooks'
import { MAX_TRIP_DAYS, planTrip, tripDates } from '@/features/trips/pack'
import { loadTrip, storeTrip, type SavedTrip } from '@/features/trips/storage'
import { newSeed } from '@/services/recommendation/random'
import { WEATHER_OPTIONS, type WeatherCondition } from '@/services/recommendation/weather'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/utils/cn'

const day = (iso: string) => format(parseISO(iso), 'EEE d MMM')

/** Pack for a trip: outfits for each day that share pieces, and a list to tick off. */
export function TripPage() {
  useDocumentTitle('Pack for a trip')
  const { user } = useAuth()
  const [trip, setTripState] = useState<SavedTrip | null>(() => (user ? loadTrip(user.id) : null))
  const [editing, setEditing] = useState(!trip)
  const setTrip = (next: SavedTrip | null) => {
    setTripState(next)
    storeTrip(next)
    if (!next) setEditing(true)
  }

  return (
    <>
      <PageHeader title="Pack for a trip" back="/discover" />
      <div className="px-5 pb-12 md:max-w-2xl lg:px-10">
        {editing || !trip ? (
          <TripSetup
            initial={trip}
            onCancel={trip ? () => setEditing(false) : undefined}
            onPlan={(setup) => {
              setTrip({ userId: user!.id, dayOccasions: {}, rerolls: {}, packed: [], ...trip, ...setup, seed: newSeed() })
              setEditing(false)
            }}
          />
        ) : (
          <TripPlanView trip={trip} onChange={setTrip} onEdit={() => setEditing(true)} />
        )}
      </div>
    </>
  )
}

type Setup = Pick<SavedTrip, 'from' | 'to' | 'occasion' | 'weather'>

function TripSetup({ initial, onPlan, onCancel }: { initial: SavedTrip | null; onPlan: (s: Setup) => void; onCancel?: () => void }) {
  const [today] = useState(() => format(new Date(), 'yyyy-MM-dd'))
  const [setup, setSetup] = useState<Setup>(
    () => initial ?? { from: format(addDays(new Date(), 1), 'yyyy-MM-dd'), to: format(addDays(new Date(), 4), 'yyyy-MM-dd'), occasion: 'casual', weather: '' },
  )
  const set = (patch: Partial<Setup>) => setSetup((s) => ({ ...s, ...patch }))
  const valid = !!setup.from && !!setup.to && setup.to >= setup.from
  const length = valid ? tripDates(setup.from, setup.to).length : 0
  return (
    <form
      className="space-y-7"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) onPlan(setup)
      }}
    >
      <p className="text-[15px] leading-relaxed text-muted">An outfit for each day from your clean clothes, chosen to share pieces so you pack less.</p>
      <div>
        <div className="grid grid-cols-2 gap-3">
          <TextField
            label="From"
            type="date"
            min={today}
            value={setup.from}
            onChange={(e) => set({ from: e.target.value, to: e.target.value > setup.to ? e.target.value : setup.to })}
          />
          <TextField label="To" type="date" min={setup.from} value={setup.to} onChange={(e) => set({ to: e.target.value })} />
        </div>
        {valid && (
          <p className="mt-2 text-[13px] text-muted">
            {length === 1 ? '1 day' : `${length} days`}
            {length === MAX_TRIP_DAYS ? ' (the most for one trip)' : ''}
          </p>
        )}
      </div>
      <section>
        <h2 className="mb-2 text-[15px] font-medium">Mostly</h2>
        <ChipRow label="Occasion">
          {OCCASIONS.filter((o) => o.value !== 'gym').map((o) => (
            <Chip key={o.value} selected={setup.occasion === o.value} onClick={() => set({ occasion: o.value })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
      </section>
      <section>
        <h2 className="mb-2 text-[15px] font-medium">Weather</h2>
        <ChipRow label="Weather">
          <Chip selected={!setup.weather} onClick={() => set({ weather: '' })}>
            Any
          </Chip>
          {WEATHER_OPTIONS.map((o) => (
            <Chip key={o.value} selected={setup.weather === o.value} onClick={() => set({ weather: o.value as WeatherCondition })}>
              {o.label}
            </Chip>
          ))}
        </ChipRow>
      </section>
      <div className="flex gap-3">
        {onCancel && (
          <Button variant="secondary" size="lg" className="flex-1" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" size="lg" className="flex-1" disabled={!valid}>
          Plan outfits
        </Button>
      </div>
    </form>
  )
}

function TripPlanView({ trip, onChange, onEdit }: { trip: SavedTrip; onChange: (t: SavedTrip | null) => void; onEdit: () => void }) {
  const data = useDiscoverData()
  const plan = useMemo(() => {
    if (data.isPending) return null
    const days = tripDates(trip.from, trip.to).map((date) => ({ date, occasion: trip.dayOccasions[date] ?? trip.occasion }))
    return planTrip({ candidates: data.candidates, days, weather: trip.weather || null, seed: trip.seed, rerolls: trip.rerolls })
  }, [data.isPending, data.candidates, trip])

  if (!plan) return <Skeleton className="h-72 rounded-[20px]" />
  if (data.candidates.length === 0) return <EmptyState icon={<Luggage />} title="Nothing to pack yet" description="Add some clothes to your wardrobe first." />

  const packed = new Set(trip.packed)
  const toggle = (id: string) => onChange({ ...trip, packed: packed.has(id) ? trip.packed.filter((x) => x !== id) : [...trip.packed, id] })
  const done = plan.pieces.filter((p) => packed.has(p.candidate.item.id)).length
  const occasionLabel = OCCASIONS.find((o) => o.value === trip.occasion)?.label ?? trip.occasion

  return (
    <div className="space-y-9">
      <section>
        <p className="font-display text-[28px] leading-tight tracking-[-0.01em]">
          {plan.pieces.length === 1 ? '1 piece' : `${plan.pieces.length} pieces`} for {plan.days.length === 1 ? '1 day' : `${plan.days.length} days`}
        </p>
        <p className="mt-1 text-[15px] text-muted">
          {day(trip.from)} – {day(trip.to)} · {occasionLabel}
          {trip.weather ? ` · ${WEATHER_OPTIONS.find((w) => w.value === trip.weather)?.label}` : ''}
        </p>
        <button type="button" onClick={onEdit} className="mt-1 h-10 text-[17px] text-tint active:opacity-50">
          Change trip
        </button>
      </section>

      <section aria-labelledby="pack-list">
        <div className="mb-2 flex items-baseline justify-between px-1">
          <h2 id="pack-list" className="font-display text-[22px] leading-tight">
            To pack
          </h2>
          <span className="text-[13px] text-muted">
            {done} of {plan.pieces.length} packed
          </span>
        </div>
        <ul className="overflow-hidden rounded-[20px] bg-field">
          {plan.pieces.map(({ candidate: { item }, days }) => {
            const ticked = packed.has(item.id)
            return (
              <li key={item.id} className="relative [&+&]:before:absolute [&+&]:before:top-0 [&+&]:before:right-4 [&+&]:before:left-[72px] [&+&]:before:h-px [&+&]:before:bg-line [&+&]:before:content-['']">
                <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 active:bg-well">
                  <ItemPhoto path={item.thumbnail_path} alt="" className="size-11 shrink-0 rounded-[10px]" />
                  <span className={cn('min-w-0 flex-1', ticked && 'text-muted')}>
                    <span className={cn('block truncate text-[17px] leading-snug', ticked && 'line-through decoration-1')}>{item.name}</span>
                    <span className="block text-[13px] text-muted">{days === 1 ? '1 day' : `${days} days`}</span>
                  </span>
                  <input type="checkbox" className="peer sr-only" checked={ticked} onChange={() => toggle(item.id)} aria-label={`Packed ${item.name}`} />
                  <span
                    aria-hidden
                    className={cn(
                      'flex size-6 shrink-0 items-center justify-center rounded-full border-[1.5px] transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ink',
                      ticked ? 'border-tint bg-tint text-white' : 'border-muted/50',
                    )}
                  >
                    {ticked && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </label>
              </li>
            )
          })}
        </ul>
      </section>

      <section aria-labelledby="pack-days">
        <h2 id="pack-days" className="mb-3 px-1 font-display text-[22px] leading-tight">
          Day by day
        </h2>
        <ol className="space-y-3">
          {plan.days.map((d) => (
            <li key={d.date} className="rounded-[20px] bg-field p-3" aria-label={day(d.date)}>
              <div className="mb-2 flex items-center justify-between gap-2 pl-1">
                <div className="min-w-0">
                  <p className="text-[15px] font-medium">{day(d.date)}</p>
                  <select
                    aria-label={`Occasion on ${day(d.date)}`}
                    value={d.occasion}
                    onChange={(e) => {
                      const dayOccasions = { ...trip.dayOccasions }
                      if (e.target.value === trip.occasion) delete dayOccasions[d.date]
                      else dayOccasions[d.date] = e.target.value
                      onChange({ ...trip, dayOccasions })
                    }}
                    className="-ml-1 h-7 appearance-none rounded-md bg-transparent px-1 text-[13px] text-tint"
                  >
                    {OCCASIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
                <button
                  type="button"
                  onClick={() => onChange({ ...trip, rerolls: { ...trip.rerolls, [d.date]: (trip.rerolls[d.date] ?? 0) + 1 } })}
                  className="flex h-9 items-center gap-1.5 rounded-full bg-fill px-3 text-[14px] text-tint active:opacity-60"
                  aria-label={`Another outfit for ${day(d.date)}`}
                >
                  <RefreshCw className="size-3.5" aria-hidden />
                  Another
                </button>
              </div>
              {d.outfit ? (
                <div className="flex items-center gap-3">
                  <OutfitCollage pieces={d.outfit.pieces.map((p) => p.item)} label={`Outfit for ${day(d.date)}`} className="aspect-square w-28 shrink-0 rounded-xl" />
                  <ul className="min-w-0 flex-1 space-y-0.5 text-[14px]">
                    {d.outfit.pieces.map((p) => (
                      <li key={p.item.id} className="truncate">
                        <Link to={`/wardrobe/${p.item.id}`} className="active:opacity-60">
                          {p.item.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="px-1 pb-1 text-[14px] text-muted">{d.message}</p>
              )}
            </li>
          ))}
        </ol>
      </section>

      <Button variant="secondary" fullWidth onClick={() => window.confirm('Clear this trip and its packing list?') && onChange(null)}>
        Clear trip
      </Button>
    </div>
  )
}
