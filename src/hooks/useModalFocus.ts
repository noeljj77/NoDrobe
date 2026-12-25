import { useEffect, useRef } from 'react'

/**
 * For full-screen steps drawn over the page (crop, rotate, touch up): the keyboard and VoiceOver
 * stay inside, Escape cancels, and closing goes back to where you were. Put the returned ref on
 * the step's outermost element, with tabIndex -1. Nothing is cancelled while it's `busy`.
 */
export function useModalFocus(onCancel: () => void, busy = false) {
  const box = useRef<HTMLDivElement>(null)
  const opener = useRef<Element | null>(null)
  const cancel = useRef<(() => void) | null>(null)
  useEffect(() => {
    cancel.current = busy ? null : onCancel
  })

  useEffect(() => {
    const root = document.getElementById('root')
    opener.current ??= document.activeElement
    if (root) root.inert = true
    box.current?.focus({ preventScroll: true })
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      cancel.current?.()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      if (root) root.inert = false
      // Once the screen behind has settled. What opened this may be gone: then the start of the page.
      setTimeout(() => {
        const free = () => !document.activeElement || document.activeElement === document.body
        if (!free()) return // another step took over
        if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus({ preventScroll: true })
        if (free()) document.querySelector('main')?.focus({ preventScroll: true })
      })
    }
  }, [])
  return box
}
