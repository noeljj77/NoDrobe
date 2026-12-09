import { describe, expect, it } from 'vitest'
import { choiceFromParams, choiceToParams, DEFAULT_CHOICE, DEFAULT_OPTIONS, seedForDay, toPreferences } from './params'

describe('discover params', () => {
  it('round-trips through the URL and ignores unknown values', () => {
    const choice = { ...DEFAULT_CHOICE, mode: 'colour' as const, harmony: 'neutral' as const, colour: 'navy' }
    expect(choiceToParams(choice).toString()).toBe('mode=colour&harmony=neutral&colour=navy')
    expect(choiceFromParams(choiceToParams(choice))).toEqual(choice)
    expect(choiceFromParams(new URLSearchParams('mode=nope&occasion=moon&colour=plaid'))).toEqual(DEFAULT_CHOICE)
  })

  it('only passes the active mode to the engine', () => {
    const prefs = toPreferences({ ...DEFAULT_CHOICE, mode: 'occasion', occasion: 'formal' }, DEFAULT_OPTIONS)
    expect(prefs).toMatchObject({ occasion: 'formal', style: null, weather: null, harmony: null, colour: null, accessories: true })
  })

  it('gives the same seed all day and a different one tomorrow', () => {
    expect(seedForDay('2026-12-09')).toBe(seedForDay('2026-12-09'))
    expect(seedForDay('2026-12-09')).not.toBe(seedForDay('2026-12-10'))
  })
})
