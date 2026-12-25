import { useRef, type MouseEvent } from 'react'

const GAP = 600
const SPOT = 30

/**
 * For lists that move up as soon as a row is dealt with: the second tap of a double tap
 * would land on whatever moved under the finger. Put the returned handler on the list as
 * `onClickCapture`; a tap in the same spot right after another is ignored. Keyboard presses aren't.
 */
export function useOneTapPerSpot() {
  const last = useRef<{ x: number; y: number; at: number } | null>(null)
  return (e: MouseEvent) => {
    if (e.detail === 0) return // a key press
    const was = last.current
    if (was && e.timeStamp - was.at < GAP && Math.hypot(e.clientX - was.x, e.clientY - was.y) < SPOT) {
      e.preventDefault()
      e.stopPropagation()
      return
    }
    last.current = { x: e.clientX, y: e.clientY, at: e.timeStamp }
  }
}
