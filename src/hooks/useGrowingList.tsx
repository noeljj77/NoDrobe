import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router'

/** How far each visited screen had grown, so going Back shows as much again and the scroll position fits. */
const grown = new Map<string, number>()

/**
 * Shows the start of a long list and adds to it well before the end scrolls into view, so a big
 * wardrobe opens as fast as a small one. Render `more` after the list.
 */
export function useGrowingList<T>(list: readonly T[], step = 40): { shown: readonly T[]; more: ReactNode } {
  const { key } = useLocation()
  const [count, setCount] = useState(() => grown.get(key) ?? step)
  useEffect(() => void grown.set(key, count), [key, count])

  const watch = useCallback(
    (el: HTMLElement | null) => {
      if (!el) return
      const observer = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setCount((c) => c + step), { rootMargin: '1500px' })
      observer.observe(el)
      return () => observer.disconnect()
    },
    [step],
  )

  return {
    shown: count < list.length ? list.slice(0, count) : list,
    // A new element each time it grows: an observer only reports changes.
    more: count < list.length ? <div key={count} ref={watch} aria-hidden /> : null,
  }
}
