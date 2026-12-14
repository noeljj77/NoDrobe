import { useMemo } from 'react'
import { addDays, format, parseISO } from 'date-fns'
import { SectionHeader } from '@/components/common'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useUpcomingPlanList } from '@/features/calendar/hooks'
import { useItemMap, useOutfits } from '@/features/outfits/hooks'
import { PlanRow } from './PlanRow'

/** Home: the next few plans in the coming two weeks. Hidden when nothing is planned. */
export function ComingUp() {
  const today = toDateKey(new Date())
  const horizon = format(addDays(parseISO(today), 14), 'yyyy-MM-dd')
  const { data } = useUpcomingPlanList(today)
  const outfits = useOutfits()
  const { map: items } = useItemMap()
  const byId = useMemo(() => new Map((outfits.data ?? []).map((o) => [o.id, o])), [outfits.data])
  // Today's outfit already has its own card above.
  const lead = (data ?? []).find((p) => p.scheduled_date === today && p.outfit_id && byId.has(p.outfit_id))
  const plans = (data ?? []).filter((p) => p !== lead && p.scheduled_date <= horizon).slice(0, 3)
  if (plans.length === 0) return null

  return (
    <section className="mb-10" aria-label="Coming up">
      <SectionHeader title="Coming up" action={{ label: 'Calendar', to: '/calendar?view=list' }} />
      <ul className="list-card">
        {plans.map((p) => (
          <li key={p.id}>
            <PlanRow plan={p} outfit={p.outfit_id ? byId.get(p.outfit_id) : undefined} items={items} today={today} />
          </li>
        ))}
      </ul>
    </section>
  )
}
