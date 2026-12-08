import { describe, expect, it } from 'vitest'
import { buildMonthGrid, buildWeek, toDateKey, weekdayLabels } from './calendarGrid'

describe('buildMonthGrid', () => {
  const today = new Date(2026, 11, 8) // Tue 8 Dec 2026

  it('pads December 2026 to whole Monday-first weeks', () => {
    const grid = buildMonthGrid(new Date(2026, 11, 1), today)
    expect(grid.length % 7).toBe(0)
    expect(grid[0]!.key).toBe('2026-11-30') // Monday before 1 Dec
    expect(grid.at(-1)!.key).toBe('2027-01-03') // Sunday after 31 Dec
  })

  it('marks in-month days and today', () => {
    const grid = buildMonthGrid(new Date(2026, 11, 1), today)
    expect(grid.filter((d) => d.inMonth)).toHaveLength(31)
    expect(grid.filter((d) => d.isToday).map((d) => d.key)).toEqual(['2026-12-08'])
  })

  it('handles February in a leap year', () => {
    const grid = buildMonthGrid(new Date(2028, 1, 1), today)
    expect(grid.filter((d) => d.inMonth)).toHaveLength(29)
  })
})

describe('buildWeek', () => {
  it('returns Monday to Sunday', () => {
    const week = buildWeek(new Date(2026, 11, 10))
    expect(week.map((d) => d.key)).toEqual([
      '2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13',
    ])
  })
})

describe('helpers', () => {
  it('formats date keys in local time', () => {
    expect(toDateKey(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05')
  })
  it('lists weekdays starting Monday', () => {
    expect(weekdayLabels().map((d) => d.long)[0]).toBe('Monday')
    expect(weekdayLabels().map((d) => d.short).join('')).toBe('MTWTFSS')
  })
})
