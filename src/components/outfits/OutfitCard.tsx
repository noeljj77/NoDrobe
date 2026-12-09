import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import { labelFor, OCCASIONS } from '@/features/clothing/options'
import type { ClothingItem } from '@/features/clothing/types'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'
import { OutfitCollage } from './OutfitCollage'
import { RatingStars } from './Rating'

export function OutfitCard({ outfit, items, from }: { outfit: OutfitWithItems; items: ReadonlyMap<string, ClothingItem>; from?: string }) {
  const pieces = outfitPieces(outfit, items)
  return (
    <Link to={`/outfits/${outfit.id}`} state={from ? { from } : undefined} className="block active:opacity-80">
      <div className="relative">
        <OutfitCollage pieces={pieces} label={outfit.name} className="aspect-square" />
        {outfit.is_favourite && (
          <span className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-surface/85 backdrop-blur" aria-label="Favourite">
            <Heart className="size-3.5 fill-current" strokeWidth={1.5} aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[14px] leading-snug">{outfit.name}</p>
        <p className="mt-0.5 flex items-center gap-2 truncate text-[12.5px] text-muted">
          <span className="truncate">
            {[outfit.occasion && labelFor(OCCASIONS, outfit.occasion), `${pieces.length} ${pieces.length === 1 ? 'piece' : 'pieces'}`].filter(Boolean).join(' · ')}
          </span>
          <RatingStars value={outfit.rating} className="shrink-0 text-text" />
        </p>
      </div>
    </Link>
  )
}
