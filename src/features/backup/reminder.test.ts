import { describe, expect, it } from 'vitest'
import { backupDue, parseLastBackup } from './reminder'

const now = Date.parse('2026-12-17T12:00:00Z')

describe('backup reminder', () => {
  it('waits for something worth keeping, then two weeks before the first nudge', () => {
    expect(backupDue({ lastBackup: null, firstAdded: null, now })).toBeNull()
    expect(backupDue({ lastBackup: null, firstAdded: '2026-12-10T10:00:00Z', now })).toBeNull()
    expect(backupDue({ lastBackup: null, firstAdded: '2026-11-20T10:00:00Z', now })).toEqual({ days: 27, never: true })
  })

  it('nudges monthly after the last backup', () => {
    expect(backupDue({ lastBackup: '2026-12-01T10:00:00Z', firstAdded: '2026-01-01T10:00:00Z', now })).toBeNull()
    expect(backupDue({ lastBackup: '2026-11-10T10:00:00Z', firstAdded: '2026-01-01T10:00:00Z', now })).toEqual({ days: 37, never: false })
  })

  it('reads only a well-formed setting', () => {
    expect(parseLastBackup({ at: '2026-11-10T10:00:00Z' })).toBe('2026-11-10T10:00:00Z')
    expect(parseLastBackup({ at: 'soon' })).toBeNull()
    expect(parseLastBackup(null)).toBeNull()
  })
})
