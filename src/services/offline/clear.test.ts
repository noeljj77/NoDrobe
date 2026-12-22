import { expect, it } from 'vitest'
import { clearNotes } from './clear'

it('signing out leaves only how the app looks and works', () => {
  for (const key of ['nodrobe.trip', 'nodrobe.today', 'nodrobe.problems', 'nodrobe.theme', 'other.app']) localStorage.setItem(key, '1')
  sessionStorage.setItem('nodrobe.discover.session', '1')
  clearNotes()
  expect(Object.keys(localStorage).sort()).toEqual(['nodrobe.theme', 'other.app'])
  expect(sessionStorage).toHaveLength(0)
  localStorage.clear()
})
