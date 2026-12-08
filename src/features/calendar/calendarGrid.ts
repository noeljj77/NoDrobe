import {
  addDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  startOfMonth,
  startOfWeek,
} from 'date-fns'

/** Weeks start on Monday (ISO / Indian convention). */
export const WEEK_STARTS_ON = 1 as const

export interface CalendarDay {
  date: Date
  /** yyyy-MM-dd — the key used for scheduled_date in the database. */
  key: string
  inMonth: boolean
  isToday: boolean
}

export function toDateKey(date: Date): string {
  return format(date, 'yyyy-MM-dd')
}

/** Every day shown in a month view, padded to whole weeks (always 5 or 6 rows). */
export function buildMonthGrid(month: Date, today: Date = new Date()): CalendarDay[] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: WEEK_STARTS_ON })
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: WEEK_STARTS_ON })
  return eachDayOfInterval({ start, end }).map((date) => ({
    date,
    key: toDateKey(date),
    inMonth: isSameMonth(date, month),
    isToday: isSameDay(date, today),
  }))
}

/** The seven days of the week containing `date`. */
export function buildWeek(date: Date, today: Date = new Date()): CalendarDay[] {
  const start = startOfWeek(date, { weekStartsOn: WEEK_STARTS_ON })
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i)
    return { date: d, key: toDateKey(d), inMonth: isSameMonth(d, date), isToday: isSameDay(d, today) }
  })
}

/** Narrow weekday labels in display order, e.g. ["M","T","W","T","F","S","S"]. */
export function weekdayLabels(): { short: string; long: string }[] {
  const start = startOfWeek(new Date(2026, 0, 5), { weekStartsOn: WEEK_STARTS_ON })
  return Array.from({ length: 7 }, (_, i) => {
    const d = addDays(start, i)
    return { short: format(d, 'EEEEE'), long: format(d, 'EEEE') }
  })
}
