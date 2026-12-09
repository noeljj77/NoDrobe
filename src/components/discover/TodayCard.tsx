import { Link, useNavigate } from 'react-router'
import { ChevronRight, Sparkles } from 'lucide-react'
import { SectionHeader, Skeleton } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { openInDiscover } from '@/features/discover/session'
import { useTodaysOutfit } from '@/features/discover/useTodaysOutfit'

/** Home's daily suggestion: the same all day, opened in Discover to swap, save or wear. */
export function TodayCard() {
  const navigate = useNavigate()
  const { rec, message, isPending } = useTodaysOutfit()

  return (
    <section className="mb-10" aria-label="Today's outfit">
      <SectionHeader title="Today's outfit" action={{ label: 'More ideas', to: '/discover' }} />
      {isPending ? (
        <Skeleton className="h-36 rounded-[var(--radius-photo)]" />
      ) : rec ? (
        <button
          type="button"
          onClick={() => {
            openInDiscover(rec)
            navigate('/discover')
          }}
          className="flex w-full items-center gap-4 rounded-[var(--radius-photo)] border border-line bg-surface p-3 text-left active:bg-well"
        >
          <OutfitCollage pieces={rec.pieces.map((p) => p.item)} label={rec.title} className="size-28 shrink-0 rounded-xl" />
          <span className="min-w-0 flex-1 py-1">
            <span className="line-clamp-3 text-[15px] leading-snug">{rec.pieces.filter((p) => p.role !== 'accessory').map((p) => p.item.name).join(' + ')}</span>
            <span className="mt-1.5 line-clamp-2 text-[13px] text-muted">{rec.summary}</span>
          </span>
          <ChevronRight className="size-5 shrink-0 text-muted" strokeWidth={1.5} aria-hidden />
        </button>
      ) : (
        <Link to="/discover" className="flex items-center gap-3 rounded-[var(--radius-photo)] border border-dashed border-line p-5 active:bg-well">
          <Sparkles className="size-5 shrink-0 text-muted" strokeWidth={1.5} aria-hidden />
          <span className="text-[15px] text-muted">{message ?? 'Add a few more pieces for daily suggestions.'}</span>
        </Link>
      )}
    </section>
  )
}
