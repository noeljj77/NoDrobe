import { describe, expect, it } from 'vitest'
import { navDirection } from './navTransitions'

describe('navDirection', () => {
  it('slides deeper screens in', () => {
    expect(navDirection('/wardrobe', '/wardrobe/abc')).toBe('push')
    expect(navDirection('/', '/settings')).toBe('push')
    expect(navDirection('/settings', '/settings/data')).toBe('push')
  })
  it('slides back up', () => {
    expect(navDirection('/wardrobe/abc', '/wardrobe')).toBe('pop')
    expect(navDirection('/settings/data', '/settings')).toBe('pop')
  })
  it('cross-fades between tabs and on replace', () => {
    expect(navDirection('/wardrobe', '/outfits')).toBe('tab')
    expect(navDirection('/wardrobe/abc', '/calendar')).toBe('tab')
    expect(navDirection('/wardrobe', '/')).toBe('tab')
    expect(navDirection('/wardrobe/new', '/wardrobe/abc', true)).toBe('tab')
  })
})
