import { useState } from 'react'
import { addMonths, format, isSameMonth, startOfMonth, subMonths } from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button, IconButton, PageHeader } from '@/components/common'
import { MonthGrid } from '@/components/calendar/MonthGrid'
import { toDateKey } from '@/features/calendar/calendarGrid'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

export function CalendarPage() {
  useDocumentTitle('Calendar')
  const today = new Date()
  const [month, setMonth] = useState(() => startOfMonth(today))
  const [selected, setSelected] = useState(today)

  const goToToday = () => {
    setMonth(startOfMonth(today))
    setSelected(today)
  }

  return (
    <>
      <PageHeader title="Calendar" />
      <div className="px-5 md:max-w-md lg:px-10 lg:max-w-[calc(28rem+5rem)]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-2xl tracking-[-0.01em]" aria-live="polite">
            {format(month, 'MMMM')} <span className="text-muted">{format(month, 'yyyy')}</span>
          </h2>
          <div className="-mr-2 flex items-center">
            {!isSameMonth(month, today) && (
              <Button variant="ghost" size="sm" onClick={goToToday}>
                Today
              </Button>
            )}
            <IconButton label="Previous month" onClick={() => setMonth((m) => subMonths(m, 1))}>
              <ChevronLeft className="size-5" strokeWidth={1.5} />
            </IconButton>
            <IconButton label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
              <ChevronRight className="size-5" strokeWidth={1.5} />
            </IconButton>
          </div>
        </div>

        <MonthGrid
          month={month}
          selectedKey={toDateKey(selected)}
          onSelect={(date) => {
            setSelected(date)
            if (!isSameMonth(date, month)) setMonth(startOfMonth(date))
          }}
        />

        <section className="mt-6 border-t border-line pt-5" aria-live="polite">
          <h3 className="text-[15px] font-medium">{format(selected, 'EEEE d MMMM')}</h3>
          <p className="mt-1 text-[15px] text-muted">
            Nothing planned. Once your wardrobe has outfits, you can plan one for this day.
          </p>
        </section>
      </div>
    </>
  )
}
