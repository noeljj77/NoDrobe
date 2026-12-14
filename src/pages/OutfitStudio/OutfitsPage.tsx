import { useCallback, useMemo, useState } from 'react'
import { useLocation } from 'react-router'
import { Layers, Plus, SlidersHorizontal } from 'lucide-react'
import { Button, ButtonLink, Chip, ChipRow, EmptyState, IconLink, PageHeader, SearchField, Skeleton } from '@/components/common'
import { OutfitCard } from '@/components/outfits/OutfitCard'
import { OutfitFilterSheet } from '@/components/outfits/OutfitFilterSheet'
import { OCCASIONS } from '@/features/clothing/options'
import { applyOutfitFilters, countOutfitRefinements, DEFAULT_OUTFIT_FILTERS, OUTFIT_SORTS } from '@/features/outfits/filters'
import { useItemMap, useOutfits } from '@/features/outfits/hooks'
import { useOutfitFilters } from '@/features/outfits/useOutfitFilters'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useDraftQuery } from '@/hooks/useDraftQuery'
import { useGrowingList } from '@/hooks/useGrowingList'
import { cn } from '@/utils/cn'

export function OutfitsPage() {
  useDocumentTitle('Outfits')
  const location = useLocation()
  const { data: outfits, isPending, isError, refetch } = useOutfits()
  const { map: items, data: wardrobe, isPending: itemsPending } = useItemMap()
  const [filters, setFilters] = useOutfitFilters()
  const commitQuery = useCallback((q: string) => setFilters({ q }), [setFilters])
  const [q, setQ] = useDraftQuery(filters.q, commitQuery)
  const [sheetOpen, setSheetOpen] = useState(false)

  const all = useMemo(() => outfits ?? [], [outfits])
  const visible = useMemo(() => applyOutfitFilters(all, { ...filters, q }, items), [all, filters, q, items])
  const { shown, more } = useGrowingList(visible)
  const refinements = countOutfitRefinements(filters)
  // Quick occasion chips: only occasions that some outfit actually uses.
  const usedOccasions = useMemo(() => OCCASIONS.filter((o) => all.some((x) => x.occasion === o.value)), [all])
  const loading = isPending || itemsPending

  return (
    <>
      <PageHeader
        title="Outfits"
        count={outfits?.length}
        actions={
          <IconLink to="/outfits/new" label="Create outfit">
            <Plus className="size-[26px]" strokeWidth={1.75} />
          </IconLink>
        }
      />
      <div className="px-5 lg:px-10">
        {all.length > 0 && (
          <>
            <div className="mb-3 flex gap-2">
              <SearchField label="Search outfits" value={q} onChange={setQ} placeholder="Search outfits or pieces…" className="flex-1" />
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label={`Filter and sort${refinements ? `, ${refinements} active` : ''}`}
                className={cn('relative flex size-11 shrink-0 items-center justify-center rounded-full', refinements ? 'bg-ink text-on-ink' : 'bg-fill text-tint')}
              >
                <SlidersHorizontal className="size-[18px]" strokeWidth={1.5} />
                {refinements > 0 && (
                  <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-surface text-[11px] font-medium text-text ring-1 ring-ink">{refinements}</span>
                )}
              </button>
            </div>
            <ChipRow label="Quick filters">
              <Chip selected={filters.favourites} onClick={() => setFilters({ favourites: !filters.favourites })}>
                Favourites
              </Chip>
              {usedOccasions.map((o) => (
                <Chip
                  key={o.value}
                  selected={filters.occasions.includes(o.value)}
                  onClick={() =>
                    setFilters({ occasions: filters.occasions.includes(o.value) ? filters.occasions.filter((v) => v !== o.value) : [...filters.occasions, o.value] })
                  }
                >
                  {o.label}
                </Chip>
              ))}
            </ChipRow>
          </>
        )}

        {loading ? (
          <Grid className="mt-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i}>
                <Skeleton className="aspect-square rounded-[var(--radius-photo)]" />
                <Skeleton className="mt-2 h-3.5 w-2/3" />
              </div>
            ))}
          </Grid>
        ) : isError ? (
          <EmptyState className="mt-6" title="Couldn't load your outfits" description="Check your connection and try again." action={<Button variant="secondary" onClick={() => void refetch()}>Try again</Button>} />
        ) : all.length === 0 ? (
          <EmptyState
            className="mt-2"
            icon={<Layers />}
            title="No outfits yet"
            description={
              (wardrobe?.length ?? 0) === 0
                ? 'Outfits are built from your wardrobe. Add a few pieces first, then combine them here.'
                : 'Pick a top, a bottom and shoes from your wardrobe, add accessories if you like, and save the look here.'
            }
            action={
              (wardrobe?.length ?? 0) === 0 ? (
                <ButtonLink to="/wardrobe/new" icon={<Plus className="size-4" />}>Add clothing</ButtonLink>
              ) : (
                <ButtonLink to="/outfits/new" icon={<Plus className="size-4" />}>Create your first outfit</ButtonLink>
              )
            }
          />
        ) : visible.length === 0 ? (
          <EmptyState
            className="mt-6"
            title={q ? `No outfits match “${q}”` : 'No outfits match these filters'}
            description="Try fewer filters or a different search."
            action={<Button variant="secondary" onClick={() => {
                setQ('')
                setFilters({ ...DEFAULT_OUTFIT_FILTERS, sort: filters.sort })
              }}>Clear search and filters</Button>}
          />
        ) : (
          <>
            <p className="mt-4 mb-3 text-[13px] text-muted" aria-live="polite">
              {visible.length} {visible.length === 1 ? 'outfit' : 'outfits'}
              {filters.sort !== 'recent' && ` · ${OUTFIT_SORTS.find((s) => s.value === filters.sort)?.label}`}
            </p>
            <Grid>
              {shown.map((o) => (
                <OutfitCard key={o.id} outfit={o} items={items} from={location.search} />
              ))}
            </Grid>
            {more}
          </>
        )}
      </div>

      <OutfitFilterSheet open={sheetOpen} onClose={() => setSheetOpen(false)} filters={filters} onChange={setFilters} resultCount={visible.length} />
    </>
  )
}

function Grid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(className, 'grid grid-cols-2 gap-x-3 gap-y-5 pb-8 sm:grid-cols-3 lg:grid-cols-4')}>{children}</div>
}
