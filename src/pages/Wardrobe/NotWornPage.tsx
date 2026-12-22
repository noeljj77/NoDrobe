import { useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { format } from 'date-fns'
import { Sparkles } from 'lucide-react'
import { ButtonLink, EmptyState, PageHeader, SegmentedControl, Skeleton } from '@/components/common'
import { ItemCard } from '@/components/wardrobe/ItemCard'
import { useClothingItems } from '@/features/clothing/hooks'
import { notWornLately, restingFor } from '@/features/home/overview'
import { useDocumentTitle } from '@/hooks/useDocumentTitle'

const SPANS = [
  { value: '30', label: '30 days' },
  { value: '60', label: '60 days' },
  { value: '90', label: '90 days' },
] as const
type Span = (typeof SPANS)[number]['value']

/** Pieces resting in the wardrobe: a nudge to wear them, or to let them go. */
export function NotWornPage() {
  useDocumentTitle('Not worn lately')
  const [params, setParams] = useSearchParams()
  const span: Span = SPANS.some((s) => s.value === params.get('days')) ? (params.get('days') as Span) : '60'
  const { data: items, isPending } = useClothingItems()
  const today = format(new Date(), 'yyyy-MM-dd')
  const resting = useMemo(() => notWornLately(items ?? [], today, Number(span)), [items, today, span])

  return (
    <>
      <PageHeader title="Not worn lately" back="/" subtitle="Pieces that have been resting. Pair one with something you love, or let it go." />
      <div className="px-5 pb-10 lg:px-10">
        <div className="mb-5">
          <SegmentedControl label="Not worn for at least" value={span} options={SPANS} onChange={(v) => setParams({ days: v }, { replace: true })} />
        </div>
        {isPending ? (
          <Skeleton className="h-60 rounded-[var(--radius-photo)]" />
        ) : resting.length === 0 ? (
          <EmptyState icon={<Sparkles />} title="Nothing has been resting" description={`No piece has gone ${span} days without being worn. New pieces count from the day you add them.`} />
        ) : (
          <>
            <p className="mb-4 text-[15px] text-muted" aria-live="polite">
              {resting.length === 1 ? '1 piece' : `${resting.length} pieces`}
            </p>
            <div className="grid grid-cols-2 gap-x-3 gap-y-5 sm:grid-cols-3 lg:grid-cols-4">
              {resting.map(({ item, days, neverWorn }) => (
                <ItemCard key={item.id} item={item} subtitle={neverWorn ? 'Never worn' : `Worn ${restingFor(days)} ago`} />
              ))}
            </div>
            <ButtonLink to="/discover" variant="secondary" fullWidth className="mt-8">
              Get outfit ideas
            </ButtonLink>
          </>
        )}
      </div>
    </>
  )
}
