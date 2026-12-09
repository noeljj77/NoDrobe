import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { outfitFiltersFromParams, outfitFiltersToParams, type OutfitFilters } from './filters'

export function useOutfitFilters() {
  const [params, setParams] = useSearchParams()
  const filters = useMemo(() => outfitFiltersFromParams(params), [params])
  const update = useCallback(
    (patch: Partial<OutfitFilters>) =>
      setParams((prev) => outfitFiltersToParams({ ...outfitFiltersFromParams(prev), ...patch }), { replace: true }),
    [setParams],
  )
  return [filters, update] as const
}
