import { beforeEach, describe, expect, it } from 'vitest'
import { THEME_STORAGE_KEY, isThemePreference, readStoredTheme, resolveTheme, storeTheme } from './theme'

describe('resolveTheme', () => {
  it('follows the system when preference is "system"', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })
  it('ignores the system for explicit preferences', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})

describe('theme storage', () => {
  beforeEach(() => localStorage.clear())

  it('defaults to system when nothing is stored', () => {
    expect(readStoredTheme()).toBe('system')
  })
  it('round-trips a stored preference', () => {
    storeTheme('dark')
    expect(readStoredTheme()).toBe('dark')
  })
  it('rejects invalid stored values', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'purple')
    expect(readStoredTheme()).toBe('system')
    expect(isThemePreference('purple')).toBe(false)
  })
})
