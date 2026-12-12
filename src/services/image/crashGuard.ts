/**
 * A phone that runs out of memory closes the page without a word. While a cut-out is being made
 * a note is kept on the device; finding one left over means the last try took the app down, so
 * it isn't started by itself again (which would close the app every time the form opens).
 */
const KEY = 'nodrobe.cutout.running'
let running = 0

function write(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, '1')
    else localStorage.removeItem(KEY)
  } catch {
    // Private browsing: no note, no guard.
  }
}

// Leaving the app on purpose isn't a crash: the note is only kept while the app is on screen.
const onVisibility = () => write(document.visibilityState === 'visible')
const onLeave = () => write(false)

export function closedAppLastTime(): boolean {
  if (running) return false
  try {
    return localStorage.getItem(KEY) === '1'
  } catch {
    return false
  }
}

/** Keep the note until the returned function is called. */
export function markRunning(): () => void {
  if (!running++) {
    onVisibility()
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onLeave)
  }
  return () => {
    if (--running) return
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pagehide', onLeave)
    write(false)
  }
}
