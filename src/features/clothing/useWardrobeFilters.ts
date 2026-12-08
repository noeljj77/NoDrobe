import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { filtersFromParams, filtersToParams, type WardrobeFilters } from './filters'

/** Wardrobe filters stored in the URL (replace, not push), so Back from an item keeps your place. */
export function useWardrobeFilters() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => filtersFromParams(params), [params])
  const update = useCallback(
    (patch: Partial<WardrobeFilters> | ((f: WardrobeFilters) => WardrobeFilters)) =>
      setParams(
        (prev) => {
          const current = filtersFromParams(prev)
          return filtersToParams(typeof patch === 'function' ? patch(current) : { ...current, ...patch })
        },
        { replace: true },
      ),
    [setParams],
  )
  return [filters, update] as const
}
