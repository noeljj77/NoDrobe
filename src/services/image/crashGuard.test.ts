import { beforeEach, describe, expect, it } from 'vitest'
import { closedAppLastTime, markRunning } from './crashGuard'

const KEY = 'nodrobe.cutout.running'

describe('crash guard', () => {
  beforeEach(() => localStorage.clear())

  it('leaves no note after a finished run', () => {
    const finished = markRunning()
    expect(localStorage.getItem(KEY)).toBe('1')
    expect(closedAppLastTime()).toBe(false) // this run, not an earlier crash
    finished()
    expect(closedAppLastTime()).toBe(false)
  })

  it('knows the app was closed by an earlier run', () => {
    localStorage.setItem(KEY, '1')
    expect(closedAppLastTime()).toBe(true)
  })

  it("doesn't count leaving the app as a crash", () => {
    const finished = markRunning()
    window.dispatchEvent(new Event('pagehide'))
    expect(localStorage.getItem(KEY)).toBeNull()
    finished()
  })
})
