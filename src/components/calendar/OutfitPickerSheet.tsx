import { useMemo, useState } from 'react'
import { Search } from 'lucide-react'
import { BottomSheet } from '@/components/common'
import { OutfitCollage } from '@/components/outfits/OutfitCollage'
import type { ClothingItem } from '@/features/clothing/types'
import { outfitPieces } from '@/features/outfits/builder'
import type { OutfitWithItems } from '@/features/outfits/types'
import { cn } from '@/utils/cn'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  outfits: readonly OutfitWithItems[]
  items: ReadonlyMap<string, ClothingItem>
  selectedId?: string | null
  onPick: (outfit: OutfitWithItems) => void
}

/** Choose one of your saved outfits (favourites first). */
export function OutfitPickerSheet({ open, onClose, title, outfits, items, selectedId, onPick }: Props) {
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return [...outfits]
      .filter((o) => !needle || o.name.toLowerCase().includes(needle) || outfitPieces(o, items).some((p) => p.name.toLowerCase().includes(needle)))
      .sort((a, b) => Number(b.is_favourite) - Number(a.is_favourite) || b.created_at.localeCompare(a.created_at))
  }, [outfits, items, q])

  return (
    <BottomSheet open={open} onClose={onClose} title={title}>
      <div className="relative mb-4">
        <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted" aria-hidden />
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search outfits"
          aria-label="Search outfits"
          className="h-11 w-full rounded-full border border-line bg-surface pr-4 pl-10 text-[15px] outline-none focus-visible:border-ink"
        />
      </div>
      {list.length === 0 ? (
        <p className="py-8 text-center text-[15px] text-muted">{outfits.length ? 'No outfits match.' : 'You have no saved outfits yet.'}</p>
      ) : (
        <ul className="grid grid-cols-2 gap-3">
          {list.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => onPick(o)} aria-pressed={o.id === selectedId} className="block w-full text-left active:opacity-80">
                <OutfitCollage
                  pieces={outfitPieces(o, items)}
                  label=""
                  className={cn('aspect-square rounded-xl', o.id === selectedId && 'ring-2 ring-ink ring-offset-2 ring-offset-bg')}
                />
                <span className="mt-1.5 block truncate text-[14px]">
                  {o.is_favourite && <span aria-label="Favourite">♥ </span>}
                  {o.name}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </BottomSheet>
  )
}
