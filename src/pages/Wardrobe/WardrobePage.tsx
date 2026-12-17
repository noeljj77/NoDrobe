import { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ChevronRight, Images, Plus, Shirt, SlidersHorizontal } from 'lucide-react'
import { useAuth } from '@/app/providers/AuthProvider'
import { loadBatch, useBatch } from '@/features/clothing/batch'
import { Button, ButtonLink, Chip, ChipRow, EmptyState, IconLink, PageHeader, SearchField, Skeleton } from '@/components/common'
import { FilterSheet } from '@/components/wardrobe/FilterSheet'
import { ItemCard } from '@/components/wardrobe/ItemCard'
import { WARDROBE_SECTIONS } from '@/constants/categories'
import { applyWardrobeFilters, countActiveFilters, DEFAULT_FILTERS, facetValues, SORT_OPTIONS } from '@/features/clothing/filters'
import { useCategories, useClothingItems } from '@/features/clothing/hooks'
import { useWardrobeFilters } from '@/features/clothing/useWardrobeFilters'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'
import { useDraftQuery } from '@/hooks/useDraftQuery'
import { useGrowingList } from '@/hooks/useGrowingList'
import { cn } from '@/utils/cn'

export function WardrobePage() {
  useDocumentTitle('Wardrobe')
  const location = useLocation()
  const { data: items, isPending, isError, refetch } = useClothingItems()
  const { index: categories, isPending: categoriesPending } = useCategories()
  const [filters, setFilters] = useWardrobeFilters()
  const commitQuery = useCallback((q: string) => setFilters({ q }), [setFilters])
  const [q, setQ] = useDraftQuery(filters.q, commitQuery)
  const [sheetOpen, setSheetOpen] = useState(false)
  const { user } = useAuth()
  const waiting = useBatch().length
  useEffect(() => {
    if (user) void loadBatch(user.id)
  }, [user])

  const all = useMemo(() => items ?? [], [items])
  const facets = useMemo(() => facetValues(all), [all])
  const visible = useMemo(() => applyWardrobeFilters(all, { ...filters, q }, categories), [all, filters, q, categories])
  const { shown, more } = useGrowingList(visible)
  const refinements = countActiveFilters(filters)
  const sortLabel = SORT_OPTIONS.find((o) => o.value === filters.sort)?.label
  const loading = isPending || categoriesPending

  const subtitleFor = (categoryId: string, subId: string | null, brand: string | null) =>
    [brand, categories.byId.get(subId ?? categoryId)?.name].filter(Boolean).join(' · ')

  const addLink = filters.section === 'all' ? '/wardrobe/new' : `/wardrobe/new?section=${filters.section}`

  return (
    <>
      <PageHeader
        title="Wardrobe"
        count={items?.length}
        actions={
          <IconLink to={addLink} label="Add clothing">
            <Plus className="size-[26px]" strokeWidth={1.75} />
          </IconLink>
        }
      />
      <div className="px-5 lg:px-10">
        {waiting > 0 && (
          <Link to="/wardrobe/batch" className="mb-3 flex items-center gap-3 rounded-[14px] bg-field px-4 py-3 active:bg-well">
            <Images className="size-5 shrink-0 text-tint" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-[15px]">{waiting === 1 ? '1 photo' : `${waiting} photos`} waiting to be added</span>
            <ChevronRight className="size-[18px] text-muted/70" aria-hidden />
          </Link>
        )}
        {all.length > 0 && (
          <div className="mb-3 flex gap-2">
            <SearchField label="Search your wardrobe" value={q} onChange={setQ} placeholder="Search name, brand, colour…" className="flex-1" />
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label={`Filter and sort${refinements ? `, ${refinements} active` : ''}`}
              className={cn(
                'relative flex size-11 shrink-0 items-center justify-center rounded-full',
                refinements ? 'bg-ink text-on-ink' : 'bg-fill text-tint',
              )}
            >
              <SlidersHorizontal className="size-[18px]" strokeWidth={1.5} />
              {refinements > 0 && (
                <span className="absolute -top-1 -right-1 flex size-5 items-center justify-center rounded-full bg-surface text-[11px] font-medium text-text ring-1 ring-ink">
                  {refinements}
                </span>
              )}
            </button>
          </div>
        )}

        <ChipRow label="Wardrobe sections">
          {WARDROBE_SECTIONS.map((s) => (
            <Chip
              key={s.slug}
              selected={s.slug === filters.section}
              onClick={() => setFilters({ section: s.slug, subcategories: [] })}
            >
              {s.label}
            </Chip>
          ))}
        </ChipRow>

        {loading ? (
          <Grid className="mt-4">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i}>
                <Skeleton className="aspect-[4/5] rounded-[var(--radius-photo)]" />
                <Skeleton className="mt-2 h-3.5 w-3/4" />
              </div>
            ))}
          </Grid>
        ) : isError ? (
          <EmptyState
            className="mt-6"
            title="Couldn't load your wardrobe"
            description="Check your connection and try again."
            action={<Button variant="secondary" onClick={() => void refetch()}>Try again</Button>}
          />
        ) : all.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={<Shirt />}
            title="Your wardrobe is empty"
            description="Photograph a piece to start. Everything you add appears here, ready to search, filter and build outfits with."
            action={<ButtonLink to={addLink} icon={<Plus className="size-4" />}>Add your first piece</ButtonLink>}
          />
        ) : visible.length === 0 ? (
          <EmptyState
            className="mt-6"
            title={q ? `Nothing matches “${q}”` : 'Nothing matches these filters'}
            description="Try fewer filters or a different search."
            action={
              <Button variant="secondary" onClick={() => {
                setQ('')
                setFilters({ ...DEFAULT_FILTERS, sort: filters.sort })
              }}>
                Clear search and filters
              </Button>
            }
          />
        ) : (
          <>
            <p className="mt-4 mb-3 text-[13px] text-muted" aria-live="polite">
              {visible.length} {visible.length === 1 ? 'piece' : 'pieces'}
              {filters.sort !== 'recent' && ` · ${sortLabel}`}
            </p>
            <Grid>
              {shown.map((item) => (
                <ItemCard
                  key={item.id}
                  item={item}
                  subtitle={subtitleFor(item.category_id, item.subcategory_id, item.brand)}
                  from={location.search}
                />
              ))}
            </Grid>
            {more}
          </>
        )}
      </div>

      <FilterSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        filters={filters}
        onChange={(patch) => setFilters(patch)}
        categories={categories}
        brands={facets.brands}
        colours={facets.colours}
        resultCount={visible.length}
      />
    </>
  )
}

function Grid({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn(className, "grid grid-cols-2 gap-x-3 gap-y-5 pb-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5")}>{children}</div>
}
