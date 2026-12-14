import { memo } from 'react'
import { Link } from 'react-router'
import { Heart } from 'lucide-react'
import type { ClothingItem } from '@/features/clothing/types'
import { ItemPhoto } from './ItemPhoto'
import { LaundryDot } from './LaundryBadge'

interface ItemCardProps {
  item: ClothingItem
  subtitle?: string
  /** Search string to return to (keeps filters when going Back). */
  from?: string
}

/** A wardrobe grid tile: photo first, quiet caption below. Memoised so typing a search doesn't redraw every tile. */
export const ItemCard = memo(function ItemCard({ item, subtitle, from }: ItemCardProps) {
  const dimmed = item.laundry_status === 'in_laundry'
  return (
    <Link to={`/wardrobe/${item.id}`} state={from ? { from } : undefined} className="group block active:opacity-80">
      <div className="relative">
        <ItemPhoto
          path={item.thumbnail_path}
          alt={item.name}
          className={`aspect-[4/5] rounded-[var(--radius-photo)] transition-opacity ${dimmed ? 'opacity-55' : ''}`}
        />
        {item.is_favourite && (
          <span className="absolute top-2 right-2 flex size-7 items-center justify-center rounded-full bg-surface/85 backdrop-blur" aria-label="Favourite">
            <Heart className="size-3.5 fill-current" strokeWidth={1.5} aria-hidden />
          </span>
        )}
      </div>
      <div className="mt-2 px-0.5">
        <p className="truncate text-[14px] leading-snug">{item.name}</p>
        <p className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-muted">
          {item.laundry_status !== 'clean' && <LaundryDot status={item.laundry_status} />}
          {subtitle}
        </p>
      </div>
    </Link>
  )
})
