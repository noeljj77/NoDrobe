import { describe, expect, it } from 'vitest'
import { formatLongDate, getGreeting } from './greeting'

const at = (h: number) => new Date(2026, 11, 8, h, 30)

describe('getGreeting', () => {
  it.each([
    [5, 'Good morning'],
    [11, 'Good morning'],
    [12, 'Good afternoon'],
    [16, 'Good afternoon'],
    [17, 'Good evening'],
    [23, 'Good evening'],
    [2, 'Good evening'],
  ])('at %i:30 says "%s"', (hour, expected) => {
    expect(getGreeting(at(hour))).toBe(expected)
  })
})

describe('formatLongDate', () => {
  it('formats weekday, day and month', () => {
    expect(formatLongDate(new Date(2026, 11, 8))).toBe('Tuesday 8 December')
  })
})
