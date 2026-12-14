import { useEffect, useState } from 'react'

/**
 * A search box backed by the URL. The input keeps its own text (so fast
 * typing never loses characters while the URL catches up) and filtering
 * should use the returned value; the URL is updated after a short pause,
 * or as soon as something is tapped, only so Back/refresh restore the search.
 */
export function useDraftQuery(urlValue: string, commit: (q: string) => void, delay = 300) {
  const [q, setQ] = useState(urlValue)
  useEffect(() => {
    if (q === urlValue) return
    const t = setTimeout(() => commit(q), delay)
    const now = () => commit(q)
    document.addEventListener('pointerdown', now, { capture: true, once: true })
    return () => {
      clearTimeout(t)
      document.removeEventListener('pointerdown', now, { capture: true })
    }
  }, [q, urlValue, commit, delay])
  return [q, setQ] as const
}
