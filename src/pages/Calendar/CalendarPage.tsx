import { useMemo, useState } from 'react'
import { useToday } from '@/hooks/useToday'
import { useSearchParams } from 'react-router'
import { addMonths, addWeeks, format, isSameMonth, parseISO, startOfMonth, startOfWeek } from 'date-fns'
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button, IconButton, IconLink, PageHeader, SegmentedControl, Skeleton } from '@/components/common'
import { DayPanel } from '@/components/calendar/DayPanel'
import { MonthGrid, type DayMarker } from '@/components/calendar/MonthGrid'
import { PlanRow } from '@/components/calendar/PlanRow'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { buildMonthGrid, buildWeek, toDateKey, WEEK_STARTS_ON } from '@/features/calendar/calendarGrid'
import { usePastPlanList, usePlansBetween, useUpcomingPlanList, useWearBetween } from '@/features/calendar/hooks'
import { dayOf, summariseDays, planMeta, planTitle } from '@/features/calendar/plans'
import { outfitPieces } from '@/features/outfits/builder'
import { useItemMap, useOutfits } from '@/features/outfits/hooks'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { cn } from '@/utils/cn'
import type { ClothingItem } from '@/features/clothing/types'
import type { Plan } from '@/features/calendar/types'
import type { OutfitWithItems } from '@/features/outfits/types'

type View = 'month' | 'week' | 'list'
const VIEWS: { value: View; label: string }[] = [
  { value: 'month', label: 'Month' },
  { value: 'week', label: 'Week' },
  { value: 'list', label: 'List' },
]

export function CalendarPage() {
  useDocumentTitle('Calendar')
  const today = useToday()
  const [params, setParams] = useSearchParams()
  const dateParam = params.get('date')
  const selectedKey = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today
  const selected = parseISO(selectedKey)
  const view: View = VIEWS.some((v) => v.value === params.get('view')) ? (params.get('view') as View) : 'month'
  // The month on screen can differ from the selected day's month while browsing.
  const [shownMonth, setShownMonth] = useState<string | null>(null)
  const month = startOfMonth(shownMonth ? parseISO(shownMonth) : selected)

  const go = (patch: { date?: string; view?: View }) => {
    const next = new URLSearchParams(params)
    if (patch.date) next.set('date', patch.date)
    if (patch.view) next.set('view', patch.view)
    if (next.get('date') === today) next.delete('date')
    if (next.get('view') === 'month') next.delete('view')
    setParams(next, { replace: true })
  }
  const selectDay = (d: Date) => {
    go({ date: toDateKey(d) })
    setShownMonth(null)
  }

  const days = useMemo(() => (view === 'week' ? buildWeek(selected, parseISO(today)) : buildMonthGrid(month)), [view, selected, month, today])
  // The panel below shows the selected day even while another month is on screen, so always load it too.
  const first = days[0]!.key
  const last = days[days.length - 1]!.key
  const from = selectedKey < first ? selectedKey : first
  const to = selectedKey > last ? selectedKey : last
  const plans = usePlansBetween(from, to)
  const wear = useWearBetween(from, to)
  const outfits = useOutfits()
  const { map: items } = useItemMap()
  const outfitMap = useMemo(() => new Map((outfits.data ?? []).map((o) => [o.id, o])), [outfits.data])
  const summary = useMemo(() => summariseDays(plans.data ?? [], wear.data ?? []), [plans.data, wear.data])

  const markers = useMemo(() => {
    const m = new Map<string, DayMarker>()
    for (const [key, info] of summary) {
      const outfitId = info.plans.find((p) => p.outfit_id && outfitMap.has(p.outfit_id))?.outfit_id ?? info.wornOutfitIds.find((id) => outfitMap.has(id))
      const outfit = outfitId ? outfitMap.get(outfitId) : undefined
      const thumb = outfit ? (outfitPieces(outfit, items)[0]?.thumbnail_path ?? null) : undefined
      m.set(key, { planned: info.plans.length > 0, worn: info.wornItemIds.length > 0, thumb })
    }
    return m
  }, [summary, outfitMap, items])

  const step = (dir: 1 | -1) => {
    if (view === 'week') selectDay(addWeeks(selected, dir))
    else setShownMonth(toDateKey(addMonths(month, dir)))
  }
  const onToday = view === 'week' ? buildWeek(selected).some((d) => d.key === today) : isSameMonth(month, parseISO(today))

  return (
    <>
      <PageHeader
        title="Calendar"
        actions={
          <IconLink to={`/calendar/plan?date=${selectedKey < today ? today : selectedKey}`} label="Plan an outfit">
            <Plus className="size-[22px]" strokeWidth={1.5} />
          </IconLink>
        }
      />
      <div className="px-5 md:max-w-md lg:max-w-[calc(28rem+5rem)] lg:px-10">
        <div className="mb-4">
          <SegmentedControl label="Calendar view" value={view} options={VIEWS} onChange={(v) => go({ view: v })} />
        </div>

        {view === 'list' ? (
          <PlanLists today={today} outfits={outfitMap} items={items} />
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-2xl tracking-[-0.01em]" aria-live="polite">
                {view === 'week' ? (
                  <>Week of {format(startOfWeek(selected, { weekStartsOn: WEEK_STARTS_ON }), 'd MMM')}</>
                ) : (
                  <>
                    {format(month, 'MMMM')} <span className="text-muted">{format(month, 'yyyy')}</span>
                  </>
                )}
              </h2>
              <div className="-mr-2 flex items-center">
                {!onToday && (
                  <Button variant="ghost" size="sm" onClick={() => selectDay(new Date())}>
                    Today
                  </Button>
                )}
                <IconButton label={view === 'week' ? 'Previous week' : 'Previous month'} onClick={() => step(-1)}>
                  <ChevronLeft className="size-5" strokeWidth={1.5} />
                </IconButton>
                <IconButton label={view === 'week' ? 'Next week' : 'Next month'} onClick={() => step(1)}>
                  <ChevronRight className="size-5" strokeWidth={1.5} />
                </IconButton>
              </div>
            </div>

            {view === 'month' ? (
              <MonthGrid month={month} today={today} selectedKey={selectedKey} markers={markers} onSelect={selectDay} />
            ) : (
              <ul className="list-card" aria-label="Week">
                {days.map((d) => {
                  const info = dayOf(summary, d.key)
                  const firstPlan = info.plans[0]
                  const outfit = firstPlan?.outfit_id ? outfitMap.get(firstPlan.outfit_id) : undefined
                  const wornOutfit = !firstPlan ? info.wornOutfitIds.map((id) => outfitMap.get(id)).find(Boolean) : undefined
                  const shownOutfit = outfit ?? wornOutfit
                  return (
                    <li key={d.key}>
                      <button
                        type="button"
                        onClick={() => selectDay(d.date)}
                        aria-pressed={d.key === selectedKey}
                        className="flex w-full items-center gap-3 py-2.5 text-left active:opacity-60"
                      >
                        <span className="w-10 shrink-0 text-center">
                          <span className="block text-[11px] text-muted">{format(d.date, 'EEE')}</span>
                          <span
                            className={cn(
                              'mx-auto flex size-8 items-center justify-center rounded-full text-[17px] tabular-nums',
                              d.key === selectedKey ? 'bg-ink font-semibold text-on-ink' : d.isToday && 'font-semibold text-tint',
                            )}
                          >
                            {format(d.date, 'd')}
                          </span>
                        </span>
                        {shownOutfit ? (
                          <OutfitCollage pieces={outfitPieces(shownOutfit, items)} label="" className="size-12 shrink-0 rounded-lg" />
                        ) : (
                          <span className="size-12 shrink-0 rounded-lg border border-dashed border-line" aria-hidden />
                        )}
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[15px]">{firstPlan ? planTitle(firstPlan, outfit) : wornOutfit ? wornOutfit.name : <span className="text-muted">Nothing planned</span>}</span>
                          <span className="block truncate text-[12px] text-muted">
                            {[firstPlan && planMeta(firstPlan, outfit?.name, null), info.plans.length > 1 && `+${info.plans.length - 1} more`, info.wornItemIds.length > 0 && 'Worn']
                              .filter(Boolean)
                              .join(' · ')}
                          </span>
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>
            )}

            {plans.isPending && !plans.data ? (
              <Skeleton className="mt-6 h-28 rounded-2xl" />
            ) : plans.error ? (
              <p role="alert" className="mt-6 text-[15px] text-muted">{plans.error.message}</p>
            ) : (
              <DayPanel key={selectedKey} dateKey={selectedKey} today={today} info={dayOf(summary, selectedKey)} outfits={outfitMap} items={items} />
            )}
          </>
        )}
      </div>
    </>
  )
}

function PlanLists({ today, outfits, items }: { today: string; outfits: ReadonlyMap<string, OutfitWithItems>; items: ReadonlyMap<string, ClothingItem> }) {
  const upcoming = useUpcomingPlanList(today)
  const [showPast, setShowPast] = useState(false)
  const past = usePastPlanList(today, showPast)

  const list = (plans: Plan[]) => (
    <ul className="list-card">
      {plans.map((p) => (
        <li key={p.id}>
          <PlanRow plan={p} outfit={p.outfit_id ? outfits.get(p.outfit_id) : undefined} items={items} today={today} />
        </li>
      ))}
    </ul>
  )

  return (
    <div className="space-y-8 pb-8">
      <section aria-labelledby="upcoming-plans">
        <h2 id="upcoming-plans" className="mb-2 px-4 text-[15px] font-semibold text-muted">Upcoming</h2>
        {upcoming.isPending ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : upcoming.data?.length ? (
          list(upcoming.data)
        ) : (
          <p className="text-[15px] text-muted">Nothing planned. Pick a day in Month view to plan an outfit.</p>
        )}
      </section>
      <section aria-labelledby="past-plans">
        <h2 id="past-plans" className="mb-2 px-4 text-[15px] font-semibold text-muted">Past plans</h2>
        {!showPast ? (
          <Button variant="secondary" size="sm" onClick={() => setShowPast(true)}>
            Show past plans
          </Button>
        ) : past.isPending ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : past.data?.length ? (
          list(past.data)
        ) : (
          <p className="text-[15px] text-muted">No past plans.</p>
        )}
      </section>
    </div>
  )
}

