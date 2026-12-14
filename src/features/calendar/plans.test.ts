import { describe, expect, it } from 'vitest'
import { canWearPlan, dayOf, findConflict, formatDayLabel, planMeta, planToValues, splitPlans, summariseDays, validatePlan, EMPTY_PLAN } from './plans'
import type { Plan } from './types'

const plan = (id: string, date: string, outfit: string | null, over: Partial<Plan> = {}): Plan => ({
  id, user_id: 'u', outfit_id: outfit, scheduled_date: date, event_name: null, occasion: null, notes: null,
  created_at: `2026-12-01T00:00:0${id.length}Z`, updated_at: '', ...over,
})

describe('plans', () => {
  const plans = [plan('a', '2026-12-10', 'o1', { event_name: 'College' }), plan('bb', '2026-12-10', 'o2'), plan('c', '2026-12-05', 'o1')]

  it('blocks the same outfit twice on a day and warns about a busy day', () => {
    expect(findConflict(plans, { date: '2026-12-10', outfitId: 'o1' })).toMatchObject({ kind: 'duplicate', plan: { id: 'a' } })
    expect(findConflict(plans, { date: '2026-12-10', outfitId: 'o3' })).toMatchObject({ kind: 'busy' })
    expect(findConflict(plans, { date: '2026-12-11', outfitId: 'o1' })).toBeNull()
    // Editing a plan doesn't conflict with itself
    expect(findConflict(plans, { date: '2026-12-05', outfitId: 'o1', ignoreId: 'c' })).toBeNull()
  })

  it('summarises plans and wear by day', () => {
    const days = summariseDays(plans, [
      { clothing_item_id: 'i1', outfit_id: 'o1', worn_on: '2026-12-05' },
      { clothing_item_id: 'i2', outfit_id: 'o1', worn_on: '2026-12-05' },
      { clothing_item_id: 'i3', outfit_id: null, worn_on: '2026-12-06' },
    ])
    expect(dayOf(days, '2026-12-10').plans.map((p) => p.id)).toEqual(['a', 'bb'])
    expect(dayOf(days, '2026-12-05')).toMatchObject({ wornOutfitIds: ['o1'], wornItemIds: ['i1', 'i2'] })
    expect(dayOf(days, '2026-12-06').wornOutfitIds).toEqual([])
    expect(dayOf(days, '2027-01-01').plans).toEqual([])
  })

  it('splits upcoming and past around today', () => {
    const { upcoming, past } = splitPlans(plans, '2026-12-09')
    expect(upcoming.map((p) => p.id)).toEqual(['a', 'bb'])
    expect(past.map((p) => p.id)).toEqual(['c'])
  })

  it('only lets a plan be worn once its day has come', () => {
    expect(canWearPlan(plan('x', '2026-12-09', 'o1'), '2026-12-09')).toBe(true)
    expect(canWearPlan(plan('x', '2026-12-10', 'o1'), '2026-12-09')).toBe(false)
    expect(canWearPlan(plan('x', '2026-12-01', null), '2026-12-09')).toBe(false)
  })

  it('validates and round-trips plan values', () => {
    expect(validatePlan(EMPTY_PLAN)).toEqual({ date: 'Choose a date', plan: 'Choose an outfit or name the event' })
    expect(validatePlan({ ...EMPTY_PLAN, date: '2026-12-10', eventName: 'Dinner' })).toEqual({})
    expect(planToValues(plans[0]!)).toEqual({ date: '2026-12-10', outfitId: 'o1', eventName: 'College', occasion: '', notes: '' })
  })
})

describe('formatDayLabel', () => {
  it('names nearby days and formats the rest', () => {
    expect(formatDayLabel('2026-12-09', '2026-12-09')).toBe('Today')
    expect(formatDayLabel('2026-12-10', '2026-12-09')).toBe('Tomorrow')
    expect(formatDayLabel('2026-12-08', '2026-12-09')).toBe('Yesterday')
    expect(formatDayLabel('2026-12-11', '2026-12-09')).toBe('Fri 11 Dec')
    expect(formatDayLabel('2027-01-01', '2026-12-09')).toBe('Fri 1 Jan 2027')
  })
})

describe('planMeta', () => {
  it("doesn't repeat an event named like its occasion", () => {
    expect(planMeta({ event_name: 'College', occasion: 'college' }, 'White tee look', 'College')).toBe('College')
    expect(planMeta({ event_name: 'Dinner', occasion: 'date' }, 'White tee look', 'Date', 'Fri 11 Dec')).toBe('Fri 11 Dec · Dinner · Date')
    // Without an outfit the event is the title, so it isn't repeated below it
    expect(planMeta({ event_name: 'Dinner', occasion: null }, undefined, null)).toBe('')
    expect(planMeta({ event_name: 'Movie', occasion: null }, 'Movie', null)).toBe('')
  })
})
