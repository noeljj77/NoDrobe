import { useEffect, useState } from 'react'

/**
 * A search box backed by the URL. The input keeps its own text (so fast
 * typing never loses characters while the URL catches up) and filtering
 * should use the returned value; the URL is updated after a short pause,
 * only so Back/refresh restore the search.
 */
export function useDraftQuery(urlValue: string, commit: (q: string) => void, delay = 300) {
  const [q, setQ] = useState(urlValue)
  useEffect(() => {
    if (q === urlValue) return
    const t = setTimeout(() => commit(q), delay)
    return () => clearTimeout(t)
  }, [q, urlValue, commit, delay])
  return [q, setQ] as const
}
