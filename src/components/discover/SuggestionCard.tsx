import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { Info, Plus, RefreshCw } from 'lucide-react'
import { IconButton } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { LaundryDot } from '@/components/wardrobe/LaundryBadge'
import { ROLE_BY_ID } from '@/features/outfits/roles'
import type { Recommendation, ReplaceTarget } from '@/services/recommendation/engine'

interface Props {
  rec: Recommendation
  onExplain: () => void
  onSwap: (target: ReplaceTarget) => void
  /** Offer to layer something on top when the wardrobe has outerwear. */
  canAddOuterwear: boolean
  /** What to do with the suggestion, right under the picture. */
  actions: ReactNode
}

/** The suggested outfit: what it looks like, what to do with it, why, and its pieces, each of which can be swapped. */
export function SuggestionCard({ rec, onExplain, onSwap, canAddOuterwear, actions }: Props) {
  const firstAccessory = rec.pieces.find((p) => p.role === 'accessory')
  const targetOf = (p: Recommendation['pieces'][number]): ReplaceTarget | null =>
    p.role === 'accessory' ? (p === firstAccessory ? 'accessories' : null) : p.role === 'other' ? null : p.role
  return (
    <article aria-label="Suggested outfit">
      <div className="relative">
        <OutfitCollage key={rec.key} pieces={rec.pieces.map((p) => p.item)} max={6} label={rec.title} className="aspect-[5/4] animate-fade-in rounded-[20px]" />
        <span className="absolute top-3 left-3 rounded-full bg-surface/90 px-2.5 py-1 text-[13px] font-medium tabular-nums shadow-sm backdrop-blur">{rec.score}% match</span>
      </div>

      <div className="mt-3">{actions}</div>

      <h2 className="mt-5 text-[17px] leading-snug font-semibold">{rec.title}</h2>
      <p className="mt-1 text-[15px] leading-relaxed text-muted">{rec.summary}</p>
      {rec.notes.map((n) => (
        <p key={n} className="mt-2 flex gap-2 text-[14px] text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {n}
        </p>
      ))}
      <button type="button" onClick={onExplain} className="-ml-1 h-10 px-1 text-[15px] text-tint active:opacity-50">
        Why this outfit?
      </button>

      <ul className="list-card mt-3" aria-label="Pieces">
        {rec.pieces.map((p) => {
          const target = targetOf(p)
          const slot = ROLE_BY_ID.get(p.role)?.short
          return (
            <li key={p.item.id} className="flex items-center">
              <Link to={`/wardrobe/${p.item.id}`} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 active:opacity-60">
                <ItemPhoto path={p.item.thumbnail_path} alt="" className="aspect-[4/5] w-12 shrink-0 rounded-lg" />
                <span className="min-w-0 flex-1">
                  <span className="block text-[12px] text-muted">{slot}</span>
                  <span className="block truncate text-[15px]">{p.item.name}</span>
                </span>
                {p.item.laundry_status !== 'clean' && <LaundryDot status={p.item.laundry_status} className="shrink-0" />}
              </Link>
              {target && (
                <IconButton label={target === 'accessories' ? 'Swap accessories' : `Swap ${slot?.toLowerCase()}`} onClick={() => onSwap(target)} className="-mr-3">
                  <RefreshCw className="size-[18px]" strokeWidth={2} />
                </IconButton>
              )}
            </li>
          )
        })}
        {canAddOuterwear && (
          <li>
            <button type="button" onClick={() => onSwap('outerwear')} className="flex min-h-12 w-full items-center gap-2 text-[15px] text-tint active:opacity-50">
              <Plus className="size-[18px]" strokeWidth={2} aria-hidden />
              Add outerwear
            </button>
          </li>
        )}
      </ul>
    </article>
  )
}
