import { Layers } from 'lucide-react'
import { ItemPhoto } from '@/components/wardrobe/ItemPhoto'
import type { ClothingItem } from '@/features/clothing/types'
import { cn } from '@/utils/cn'

interface OutfitCollageProps {
  /** Pieces in display order (top to toe). */
  pieces: ClothingItem[]
  className?: string
  /** Accessible description, e.g. the outfit name. */
  label: string
  /** Most photos to show (4 for cards, 6 for large previews); the rest become "+n". */
  max?: 4 | 6
}

/**
 * The outfit as a photo collage. 1 piece fills the frame, 2 sit side by side,
 * 3 put the first in a tall column, 4 make a 2×2 grid, 5–6 a 3×2 grid
 * (5: first piece tall). Every piece is shown whole on the light photo backing. Pieces beyond `max` are counted on the last tile.
 */
export function OutfitCollage({ pieces, className, label, max = 4 }: OutfitCollageProps) {
  const shown = pieces.slice(0, max)
  const extra = pieces.length - shown.length
  const n = shown.length
  const wide = n >= 5

  return (
    <figure
      className={cn(
        'grid gap-0.5 overflow-hidden rounded-[var(--radius-photo)] bg-line',
        n >= 2 && (wide ? 'grid-cols-3' : 'grid-cols-2'),
        n >= 3 ? 'grid-rows-2' : 'grid-rows-1',
        className,
      )}
      aria-label={`${label}: ${pieces.map((p) => p.name).join(', ') || 'no pieces yet'}`}
      role="img"
    >
      {n === 0 && (
        <div className="flex items-center justify-center bg-well text-muted/60">
          <Layers className="size-8" strokeWidth={1} aria-hidden />
        </div>
      )}
      {shown.map((piece, i) => (
        <div key={piece.id} className={cn('relative min-h-0', i === 0 && (n === 3 || n === 5) && 'row-span-2')}>
          <ItemPhoto path={piece.thumbnail_path} alt="" className="size-full [&_img]:bg-[#ecebe8] [&_img]:object-contain" />
          {extra > 0 && i === n - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-lg font-semibold text-white">+{extra}</span>
          )}
        </div>
      ))}
    </figure>
  )
}
