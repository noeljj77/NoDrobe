import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { buildMonthGrid, weekdayLabels } from '@/features/calendar/calendarGrid'
import { cn } from '@/utils/cn'

export interface DayMarker {
  planned: boolean
  worn: boolean
  /** Thumbnail of the planned (or worn) outfit's first piece. */
  thumb?: string | null
}

interface MonthGridProps {
  month: Date
  /** yyyy-MM-dd */
  today: string
  selectedKey: string
  onSelect: (date: Date) => void
  markers?: ReadonlyMap<string, DayMarker>
}

export function MonthGrid({ month, today, selectedKey, onSelect, markers }: MonthGridProps) {
  const days = useMemo(() => buildMonthGrid(month, parseISO(today)), [month, today])
  const labels = useMemo(() => weekdayLabels(), [])

  return (
    <div role="grid" aria-label={format(month, 'MMMM yyyy')}>
      <div role="row" className="mb-1 grid grid-cols-7">
        {labels.map((l, i) => (
          <abbr role="columnheader" key={i} title={l.long} className="py-2 text-center text-xs text-muted no-underline">
            {l.short}
          </abbr>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-y-0.5">
        {days.map((day) => {
          const selected = day.key === selectedKey
          const m = markers?.get(day.key)
          return (
            <button
              key={day.key}
              type="button"
              role="gridcell"
              aria-selected={selected}
              aria-current={day.isToday ? 'date' : undefined}
              aria-label={format(day.date, 'EEEE d MMMM') + (m?.planned ? ', outfit planned' : '') + (m?.worn ? ', outfit worn' : '')}
              onClick={() => onSelect(day.date)}
              className="group flex min-h-[4.4rem] flex-col items-center pt-1"
            >
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-full text-[15px] tabular-nums transition-colors',
                  !day.inMonth && 'text-muted',
                  day.isToday && !selected && 'font-semibold text-tint',
                  selected ? 'bg-ink font-semibold text-on-ink' : 'group-active:bg-well',
                )}
              >
                {format(day.date, 'd')}
              </span>
              <span aria-hidden className="mt-0.5 flex h-7 items-center">
                {m?.thumb !== undefined && (m.planned || m.worn) ? (
                  <ItemPhoto path={m.thumb} alt="" className={cn('size-7 rounded-[7px]', !day.inMonth && 'opacity-50')} />
                ) : m?.planned ? (
                  <span className="size-1.5 rounded-full bg-text" />
                ) : m?.worn ? (
                  <span className="size-1.5 rounded-full bg-muted/60" />
                ) : null}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
