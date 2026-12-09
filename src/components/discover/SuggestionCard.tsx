import { Link } from 'react-router'
import { Info } from 'lucide-react'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import { LaundryDot } from '@/components/wardrobe/LaundryBadge'
import { ROLE_BY_ID } from '@/features/outfits/roles'
import { getColour } from '@/services/colour/palette'
import type { Recommendation } from '@/services/recommendation/engine'

/** The suggested outfit: collage, score, why, and the pieces. */
export function SuggestionCard({ rec, onExplain }: { rec: Recommendation; onExplain: () => void }) {
  const palette = [...new Set(rec.pieces.map((p) => p.item.primary_colour).filter((c): c is string => !!c))]
  return (
    <article aria-label="Suggested outfit">
      <div className="relative">
        <OutfitCollage pieces={rec.pieces.map((p) => p.item)} max={6} label={rec.title} className="aspect-square rounded-2xl" />
        <span className="absolute top-3 left-3 rounded-full bg-surface/90 px-2.5 py-1 text-[13px] font-medium tabular-nums shadow-sm backdrop-blur">
          {rec.score}% match
        </span>
      </div>

      {palette.length > 0 && (
        <div className="mt-3 flex gap-1.5" aria-label={`Colours: ${palette.map((c) => getColour(c)?.label ?? c).join(', ')}`}>
          {palette.map((c) => (
            <span key={c} className="size-4 rounded-full border border-black/10" style={{ backgroundColor: getColour(c)?.hex }} />
          ))}
        </div>
      )}

      <h2 className="mt-3 text-[17px] leading-snug font-medium">{rec.title}</h2>
      <p className="mt-1.5 text-[15px] leading-relaxed text-muted">{rec.summary}</p>
      {rec.notes.map((n) => (
        <p key={n} className="mt-2 flex gap-2 text-[13px] text-muted">
          <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
          {n}
        </p>
      ))}
      <button type="button" onClick={onExplain} className="mt-2 -ml-1 px-1 py-1 text-sm underline underline-offset-4">
        Why this outfit?
      </button>

      <ul className="mt-4 divide-y divide-line border-y border-line" aria-label="Pieces">
        {rec.pieces.map((p) => (
          <li key={p.item.id}>
            <Link to={`/wardrobe/${p.item.id}`} className="flex items-center gap-3 py-2 active:bg-well">
              <ItemPhoto path={p.item.thumbnail_path} alt="" className="aspect-[4/5] w-11 shrink-0 rounded-lg" />
              <span className="min-w-0 flex-1">
                <span className="block text-[12px] tracking-[0.06em] text-muted uppercase">{ROLE_BY_ID.get(p.role)?.short}</span>
                <span className="block truncate text-[15px]">{p.item.name}</span>
              </span>
              {p.item.laundry_status !== 'clean' && <LaundryDot status={p.item.laundry_status} className="mr-2" />}
            </Link>
          </li>
        ))}
      </ul>
    </article>
  )
}
